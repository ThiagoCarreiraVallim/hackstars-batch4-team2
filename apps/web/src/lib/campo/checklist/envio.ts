// Envio do checklist do /campo (servidor do Next): valida o multipart com zod, confere o
// SHA-256 de cada foto, checa a permissão e chama POST /checklists com Idempotency-Key.
// Também: validação por IA (polling), refazer foto e escolha do km.
import { createHash } from 'node:crypto';
import { can, type AuthUser } from '@frota/auth';
import { z } from 'zod';
import { ApiError, condutorAtual, type ChecklistCampoApi } from './api';
import { errosFotos, errosRespostas, validarKm, type ErroRascunho } from './rascunho';
import { semanaDe } from './semana';
import { completarPosicoes, validacaoPendente, validacaoSchema, type Validacao } from './validacao';

export const MIMES_FOTO = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const TAMANHO_MAXIMO_FOTO = 10 * 1024 * 1024;
export const MAXIMO_FOTOS = 12;

const sha256 = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-f0-9]{64}$/, 'SHA-256 inválido');
const posicao = z.string().regex(/^[a-z0-9_]{1,50}$/, 'posição inválida');
const coordenada = (lim: number) => z.number().min(-lim).max(lim).nullish();
const validacaoToken = z.string().min(1).max(8000);

export const dadosEnvioSchema = z.object({
  id: z.uuid(),
  veiculo_id: z.uuid(),
  km: z.number().int().min(0),
  respostas: z
    .array(z.object({ item: z.string().min(1).max(100), valor: z.enum(['sim', 'nao']) }))
    .max(100),
  itens_nok: z.array(z.string().min(1).max(200)).max(100),
  realizado_em: z.coerce.date(),
  /** #86: só a contagem vai para a auditoria. */
  pre_validacoes_reprovadas: z.number().int().min(0).max(1000).optional(),
  fotos: z
    .array(
      z.object({
        posicao,
        sha256,
        mimetype: z.enum(MIMES_FOTO),
        capturada_em: z.coerce.date(),
        latitude: coordenada(90),
        longitude: coordenada(180),
        /** Token da pré-validação (#86): a API grava a validação sem o worker. */
        validacao_token: validacaoToken.optional(),
      }),
    )
    .max(MAXIMO_FOTOS),
});
export type DadosEnvio = z.output<typeof dadosEnvioSchema>;

export interface FotoRecebida {
  meta: DadosEnvio['fotos'][number];
  bytes: Buffer;
}

type Lido =
  { ok: true; dados: DadosEnvio; fotos: FotoRecebida[] } | { ok: false; erros: ErroRascunho[] };

const hashDe = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** Lê e valida o FormData do navegador (campo `dados` em JSON + arquivos `foto`). */
export async function lerEnvio(form: FormData): Promise<Lido> {
  let json: unknown;
  try {
    json = JSON.parse(String(form.get('dados') ?? ''));
  } catch {
    return { ok: false, erros: [{ campo: 'dados', mensagem: 'Envio inválido.' }] };
  }
  const r = dadosEnvioSchema.safeParse(json);
  if (!r.success) {
    return {
      ok: false,
      erros: r.error.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message })),
    };
  }
  const arquivos = form.getAll('foto').filter((f): f is File => typeof f !== 'string');
  if (arquivos.length !== r.data.fotos.length) {
    return { ok: false, erros: [{ campo: 'fotos', mensagem: 'Fotos e dados não batem.' }] };
  }
  const fotos: FotoRecebida[] = [];
  const erros: ErroRascunho[] = [];
  for (const [i, arquivo] of arquivos.entries()) {
    const meta = r.data.fotos[i]!;
    if (arquivo.size > TAMANHO_MAXIMO_FOTO) {
      erros.push({ campo: `foto_${meta.posicao}`, mensagem: 'Foto acima de 10 MB.' });
      continue;
    }
    const bytes = Buffer.from(await arquivo.arrayBuffer());
    if (hashDe(bytes) !== meta.sha256) {
      erros.push({
        campo: `foto_${meta.posicao}`,
        mensagem: 'A foto chegou diferente. Tire de novo.',
      });
      continue;
    }
    fotos.push({ meta, bytes });
  }
  return erros.length ? { ok: false, erros } : { ok: true, dados: r.data, fotos };
}

/** Corpo de POST /checklists (criarChecklistSchema da API, em snake_case). */
export function montarCorpoApi(
  dados: DadosEnvio,
  fotos: FotoRecebida[],
  condutorId: string,
  modeloId?: string,
) {
  return {
    veiculo_id: dados.veiculo_id,
    condutor_id: condutorId,
    ...(modeloId ? { modelo_id: modeloId } : {}),
    km: dados.km,
    fotos: fotos.map(({ meta, bytes }) => ({
      posicao: meta.posicao,
      base64: bytes.toString('base64'),
      mimetype: meta.mimetype,
      sha256: meta.sha256,
      capturada_em: meta.capturada_em.toISOString(),
      latitude: meta.latitude ?? null,
      longitude: meta.longitude ?? null,
      ...(meta.validacao_token ? { validacao_token: meta.validacao_token } : {}),
    })),
    respostas: dados.respostas,
    itens_nok: dados.itens_nok,
    realizado_em: dados.realizado_em.toISOString(),
    origem: 'web' as const,
    ...(dados.pre_validacoes_reprovadas != null
      ? { pre_validacoes_reprovadas: dados.pre_validacoes_reprovadas }
      : {}),
  };
}

export type ResultadoEnvio =
  | {
      ok: true;
      id: string;
      liberacao: { cartao: 'liberado' | 'mantido'; motivo: string; prime: boolean } | null;
      chamados_abertos: { id: string; categoria: string; protocolo: string | null }[];
      /** Entregue fora do prazo (C2): a aprovação leva até 10 min. */
      em_aprovacao: { enviado_em: string; aprovacao_ate: string } | null;
    }
  | { ok: false; status: number; mensagem: string; erros?: ErroRascunho[] };

export interface Deps {
  sessao: AuthUser | null;
  api: ChecklistCampoApi;
  env?: Record<string, string | undefined>;
  agora?: Date;
}

const falha = (status: number, mensagem: string, erros?: ErroRascunho[]): ResultadoEnvio => ({
  ok: false,
  status,
  mensagem,
  ...(erros ? { erros } : {}),
});

function erroDaApi(e: unknown): ResultadoEnvio {
  if (e instanceof ApiError) {
    if (e.status === 403) return falha(403, 'Seu perfil não pode fazer checklist.');
    if (e.status >= 400 && e.status < 500) return falha(e.status, e.message);
  }
  return falha(502, 'Não foi possível falar com o servidor. Tente de novo.');
}

export async function processarEnvio(form: FormData, deps: Deps): Promise<ResultadoEnvio> {
  if (!can(deps.sessao, 'checklists:criar'))
    return falha(403, 'Seu perfil não pode fazer checklist.');
  const lido = await lerEnvio(form);
  if (!lido.ok) return falha(400, 'Confira o que faltou.', lido.erros);
  const { dados, fotos } = lido;
  try {
    const [condutorId, veiculo, modelo] = await Promise.all([
      condutorAtual(deps.api, deps.env),
      deps.api.veiculo(dados.veiculo_id),
      deps.api.modeloVigente(),
    ]);
    if (!condutorId)
      return falha(403, 'Seu usuário não está ligado a um condutor. Fale com o gestor.');
    if (!veiculo) return falha(404, 'Veículo não encontrado.');
    if (!modelo) return falha(409, 'Não há modelo de checklist ativo. Fale com a gestão de frota.');
    const km = validarKm(dados.km, veiculo.kmAtual);
    const respostas = Object.fromEntries(dados.respostas.map((r) => [r.item, r.valor]));
    const erros = [
      ...errosFotos(Object.fromEntries(fotos.map((f) => [f.meta.posicao, true])), modelo),
      ...(km ? [{ campo: 'km', mensagem: km }] : []),
      ...errosRespostas(respostas, modelo.perguntas),
    ];
    if (erros.length) return falha(400, 'Confira o que faltou.', erros);

    const r = await deps.api.criarChecklist(
      montarCorpoApi(dados, fotos, condutorId, modelo.id),
      dados.id,
    );
    const agora = deps.agora ?? new Date();
    // C2 (#60) devolve a situação do prazo; sem ela (API antiga), cópia local da regra da sexta 17h.
    // TODO(C2): remover a cópia local quando toda API em uso tiver prazo_situacao
    const foraDoPrazo = r.prazoSituacao
      ? r.prazoSituacao === 'em_aprovacao'
      : dados.realizado_em.getTime() > semanaDe(dados.realizado_em).prazo.getTime();
    const aprovacaoAte = r.aprovacaoAte ?? new Date(agora.getTime() + 10 * 60_000);
    return {
      ok: true,
      id: r.id,
      liberacao: r.liberacao,
      chamados_abertos: r.chamadosAbertos,
      em_aprovacao: foraDoPrazo
        ? {
            enviado_em: agora.toISOString(),
            aprovacao_ate: aprovacaoAte.toISOString(),
          }
        : null,
    };
  } catch (e) {
    return erroDaApi(e);
  }
}

/** Validação por IA; 404 (rota ainda não existe) = tudo pendente. */
export async function consultarValidacao(
  checklistId: string,
  posicoes: string[],
  api: Pick<ChecklistCampoApi, 'validacao'>,
): Promise<Validacao> {
  const bruto = await api.validacao(checklistId);
  if (bruto === null) return validacaoPendente(checklistId, posicoes);
  const r = validacaoSchema.safeParse(bruto);
  return r.success ? completarPosicoes(r.data, posicoes) : validacaoPendente(checklistId, posicoes);
}

export const refazerFotoSchema = z.object({
  checklist_id: z.uuid(),
  posicao,
  sha256,
  validacao_token: validacaoToken.optional(),
});

/** Foto refeita: confere o hash e manda para POST /checklists/:id/fotos (multipart). */
export async function refazerFoto(form: FormData, deps: Deps): Promise<ResultadoSimples> {
  if (!can(deps.sessao, 'checklists:criar'))
    return { ok: false, mensagem: 'Seu perfil não pode fazer checklist.' };
  const campos = refazerFotoSchema.safeParse({
    checklist_id: form.get('checklist_id'),
    posicao: form.get('posicao'),
    sha256: form.get('sha256'),
    validacao_token: form.get('validacao_token') || undefined,
  });
  const arquivo = form.get('arquivo');
  if (!campos.success || !arquivo || typeof arquivo === 'string')
    return { ok: false, mensagem: 'Envio inválido.' };
  if (
    !(MIMES_FOTO as readonly string[]).includes(arquivo.type) ||
    arquivo.size > TAMANHO_MAXIMO_FOTO
  )
    return { ok: false, mensagem: 'Foto inválida ou acima de 10 MB.' };
  const bytes = Buffer.from(await arquivo.arrayBuffer());
  if (hashDe(bytes) !== campos.data.sha256)
    return { ok: false, mensagem: 'A foto chegou diferente. Tire de novo.' };
  const saida = new FormData();
  saida.set('arquivo', new Blob([bytes], { type: arquivo.type }), `${campos.data.posicao}.jpg`);
  saida.set('posicao', campos.data.posicao);
  saida.set('sha256', campos.data.sha256);
  if (campos.data.validacao_token) saida.set('validacao_token', campos.data.validacao_token);
  try {
    await deps.api.enviarFoto(campos.data.checklist_id, saida);
    return { ok: true };
  } catch (e) {
    return { ok: false, mensagem: mensagemDe(e) };
  }
}

export type ResultadoSimples = { ok: true } | { ok: false; mensagem: string };

const mensagemDe = (e: unknown) =>
  e instanceof ApiError && e.status < 500
    ? e.message
    : 'Não foi possível falar com o servidor. Tente de novo.';

/** Escolha do km depois da leitura do painel pela IA (R10: só vale com a confirmação). */
export async function escolherKm(
  checklistId: string,
  km: number,
  fonte: 'ia' | 'condutor',
  deps: Deps,
): Promise<ResultadoSimples> {
  if (!can(deps.sessao, 'checklists:criar'))
    return { ok: false, mensagem: 'Seu perfil não pode fazer checklist.' };
  const r = z
    .object({ id: z.uuid(), km: z.number().int().min(0), fonte: z.enum(['ia', 'condutor']) })
    .safeParse({ id: checklistId, km, fonte });
  if (!r.success) return { ok: false, mensagem: 'Km inválido.' };
  try {
    await deps.api.corrigirKm(r.data.id, r.data.km, r.data.fonte);
    return { ok: true };
  } catch (e) {
    return { ok: false, mensagem: mensagemDe(e) };
  }
}
