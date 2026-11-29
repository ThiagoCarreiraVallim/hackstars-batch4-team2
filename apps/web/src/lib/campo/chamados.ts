// Aba Chamados do /campo: categorias do C5 (prazo e prioridade fixos), limites das evidências,
// textos de "Meus chamados" e o envio (Route Handler /campo/chamado/enviar).
// Este arquivo também entra no bundle do navegador (o formulário valida antes de enviar):
// só `import type` de ./api e ./contexto, que leem Logto e cookies no servidor.
import { can, type AuthUser } from '@frota/auth';
import { z } from 'zod';
import { ApiError } from '../usuarios/api';
import { formatarDataHora } from '../formatar';
import type { CampoApi, ChamadoCampo, STATUS_CHAMADO_API } from './api';
import type { ContextoCampo } from './contexto';
import { travaApp } from './situacao';

export type PrioridadeChamado = 'alta' | 'media' | 'baixa';

/** TODO(C5): até a tabela `categorias_chamado` entrar, a lista do contrato fica aqui. */
export const CATEGORIAS_CHAMADO = [
  { nome: 'Freio', prazoDias: 1, prioridade: 'alta' },
  { nome: 'Luz de alerta', prazoDias: 1, prioridade: 'alta' },
  { nome: 'Pneu', prazoDias: 3, prioridade: 'media' },
  { nome: 'Óleo', prazoDias: 5, prioridade: 'baixa' },
  { nome: 'Motor', prazoDias: 2, prioridade: 'alta' },
  { nome: 'Elétrica', prazoDias: 3, prioridade: 'media' },
  { nome: 'Lataria', prazoDias: 7, prioridade: 'baixa' },
  { nome: 'Outro', prazoDias: 3, prioridade: 'media' },
  { nome: 'Vidro', prazoDias: 4, prioridade: 'baixa' },
  { nome: 'Ar-condicionado', prazoDias: 5, prioridade: 'baixa' },
  { nome: 'Bateria', prazoDias: 2, prioridade: 'media' },
] as const satisfies readonly {
  nome: string;
  prazoDias: number;
  prioridade: PrioridadeChamado;
}[];

export type CategoriaChamado = (typeof CATEGORIAS_CHAMADO)[number];
export type NomeCategoria = CategoriaChamado['nome'];

const NOMES_CATEGORIAS = CATEGORIAS_CHAMADO.map((c) => c.nome) as [
  NomeCategoria,
  ...NomeCategoria[],
];

/** No app, estas categorias só abrem com pelo menos uma evidência (C5). */
export const CATEGORIAS_COM_EVIDENCIA: readonly NomeCategoria[] = ['Pneu', 'Lataria', 'Vidro'];

export const ROTULO_PRIORIDADE: Record<PrioridadeChamado, string> = {
  alta: 'alta',
  media: 'média',
  baixa: 'baixa',
};

export function categoriaChamado(nome: string | null | undefined): CategoriaChamado | undefined {
  return CATEGORIAS_CHAMADO.find((c) => c.nome === nome);
}

export function evidenciaObrigatoria(categoria: string | null | undefined): boolean {
  return CATEGORIAS_COM_EVIDENCIA.some((c) => c === categoria);
}

export const textoPrazo = (c: Pick<CategoriaChamado, 'prazoDias' | 'prioridade'>) =>
  `Prazo: ${c.prazoDias} dia(s) · prioridade ${ROTULO_PRIORIDADE[c.prioridade]}`;

export const mensagemObrigatoria = (categoria: string) =>
  `Para ${categoria} é preciso anexar pelo menos uma evidência (foto, vídeo ou documento).`;

// ---------------------------------------------------------------------------------------------
// Evidências: limites e validação (navegador e servidor usam as mesmas funções)

const MB = 1024 * 1024;
export const MAX_EVIDENCIAS = 5;
/** Mesmo limite por arquivo da API (TAMANHO_MAXIMO_EVIDENCIA). */
export const MAX_BYTES_EVIDENCIA = 10 * MB;
/** 18 MB de arquivo ≈ 24 MB em base64: cabe no LIMITE_CORPO_JSON (25 MB) da API. */
export const MAX_BYTES_TOTAL = 18 * MB;

export const MENSAGENS_EVIDENCIA = {
  maximo: 'Máximo de 5 evidências.',
  tamanho: 'Arquivo acima de 10 MB.',
  total: 'As evidências passam de 18 MB juntas. Remova alguma.',
  tipo: 'Tipo de arquivo não aceito. Use foto, vídeo ou PDF.',
  vazio: 'Arquivo vazio. Anexe de novo.',
} as const;

export type TipoEvidencia = 'foto' | 'video' | 'documento';

/** Tipo da evidência pelo mimetype do arquivo; null = não aceito. */
export function tipoEvidencia(mimetype: string): TipoEvidencia | null {
  const m = mimetype.toLowerCase();
  if (m.startsWith('image/')) return 'foto';
  if (m.startsWith('video/')) return 'video';
  if (m === 'application/pdf') return 'documento';
  return null;
}

/** Mimetypes que a API aceita hoje em `foto` (MIMETYPES_EVIDENCIA de apps/api). */
export const MIMETYPES_FOTO_API = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
] as const;

type ArquivoMedido = { size: number; type: string };

/** Erro ao incluir `novo` numa lista que já tem `atuais`; null = pode incluir. */
export function validarNovaEvidencia(
  atuais: readonly ArquivoMedido[],
  novo: ArquivoMedido,
): string | null {
  if (atuais.length >= MAX_EVIDENCIAS) return MENSAGENS_EVIDENCIA.maximo;
  if (!tipoEvidencia(novo.type)) return MENSAGENS_EVIDENCIA.tipo;
  if (novo.size <= 0) return MENSAGENS_EVIDENCIA.vazio;
  if (novo.size > MAX_BYTES_EVIDENCIA) return MENSAGENS_EVIDENCIA.tamanho;
  const total = atuais.reduce((s, a) => s + a.size, 0) + novo.size;
  if (total > MAX_BYTES_TOTAL) return MENSAGENS_EVIDENCIA.total;
  return null;
}

/** Erro da lista inteira (usado no servidor); null = dentro dos limites. */
export function validarEvidencias(lista: readonly ArquivoMedido[]): string | null {
  if (lista.length > MAX_EVIDENCIAS) return MENSAGENS_EVIDENCIA.maximo;
  for (let i = 0; i < lista.length; i++) {
    const erro = validarNovaEvidencia(lista.slice(0, i), lista[i]!);
    if (erro) return erro;
  }
  return null;
}

export function hexDe(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 do arquivo no navegador (Web Crypto). */
export async function sha256NoNavegador(arquivo: Blob): Promise<string> {
  return hexDe(await globalThis.crypto.subtle.digest('SHA-256', await arquivo.arrayBuffer()));
}

/**
 * SHA-256 no servidor com `node:crypto`. `getBuiltinModule` evita que o bundler do navegador
 * tente resolver os módulos do Node (este arquivo também vai para o cliente).
 */
export function sha256NoServidor(bytes: Uint8Array): string {
  const nodeCrypto = process.getBuiltinModule('node:crypto');
  return nodeCrypto.createHash('sha256').update(bytes).digest('hex');
}

export function base64NoServidor(bytes: Uint8Array): string {
  return process.getBuiltinModule('node:buffer').Buffer.from(bytes).toString('base64');
}

const horaCuiaba = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Cuiaba',
  hour: '2-digit',
  minute: '2-digit',
});

/** "Código 3f9a0c12de… · 14:05" (hora de Cuiabá). */
export const codigoEvidencia = (sha256: string, em: Date) =>
  `Código ${sha256.slice(0, 10)}… · ${horaCuiaba.format(em)}`;

// ---------------------------------------------------------------------------------------------
// Meus chamados

export type StatusChamado = (typeof STATUS_CHAMADO_API)[number];
type Tom = 'ok' | 'atencao' | 'critico' | 'info' | 'neutro';

/** Status do C5 e os atuais (CHAMADO_STATUS) com o mesmo rótulo. */
export const STATUS_CHAMADO_CAMPO: Record<StatusChamado, { rotulo: string; tom: Tom }> = {
  novo: { rotulo: 'Aguardando validação', tom: 'atencao' },
  aberto: { rotulo: 'Aguardando validação', tom: 'atencao' },
  aguardando: { rotulo: 'Aguardando validação', tom: 'atencao' },
  em_tratamento: { rotulo: 'Em tratamento', tom: 'info' },
  em_andamento: { rotulo: 'Em tratamento', tom: 'info' },
  resolvido: { rotulo: 'Resolvido', tom: 'ok' },
  cancelado: { rotulo: 'Cancelado', tom: 'neutro' },
};

/** sla_horas em dias, arredondado para cima (mínimo 1). */
export const prazoEmDias = (slaHoras: number) => Math.max(1, Math.ceil(slaHoras / 24));

export function estaAtrasado(
  c: Pick<ChamadoCampo, 'status' | 'abertoEm' | 'slaHoras'>,
  agora: Date,
): boolean {
  if (c.status === 'resolvido' || c.status === 'cancelado') return false;
  return c.abertoEm.getTime() + c.slaHoras * 3_600_000 < agora.getTime();
}

/** Do mais novo para o mais antigo (sem mudar a lista recebida). */
export const ordenarChamados = <T extends Pick<ChamadoCampo, 'abertoEm'>>(lista: readonly T[]) =>
  [...lista].sort((a, b) => b.abertoEm.getTime() - a.abertoEm.getTime());

/** Linhas do "Histórico": o da API, se vier; senão a abertura e o status atual. */
export function linhasHistorico(
  c: Pick<ChamadoCampo, 'historico' | 'abertoEm' | 'status'>,
): string[] {
  if (c.historico?.length) return c.historico.map((h) => `${formatarDataHora(h.em)} · ${h.texto}`);
  return [`Aberto em ${formatarDataHora(c.abertoEm)}`, STATUS_CHAMADO_CAMPO[c.status].rotulo];
}

/** Protocolo da API; sem ele, os 8 primeiros caracteres do id (nunca a data). */
export const protocoloDoChamado = (c: Pick<ChamadoCampo, 'protocolo' | 'id'>) =>
  c.protocolo ?? c.id.slice(0, 8).toUpperCase();

export const mensagemSucesso = (protocolo: string, evidencias: number, prazoDias: number) =>
  `Chamado ${protocolo} aberto com ${evidencias} evidência(s). Prazo: ${prazoDias} dia(s).`;

// ---------------------------------------------------------------------------------------------
// Envio (servidor)

export const MENSAGEM_SEM_PERMISSAO = 'Seu perfil não pode abrir chamados.';
export const MENSAGEM_FALHA = 'Não foi possível abrir o chamado. Tente de novo.';
export const MAX_DESCRICAO = 4000;

const MENSAGENS_FORM = {
  categoria: 'Escolha o tipo do chamado.',
  descricaoCurta: 'Conte o que aconteceu (pelo menos 5 caracteres).',
  descricaoLonga: 'A descrição passa de 4000 caracteres.',
} as const;

/** Validação do navegador antes de enviar (o servidor repete tudo). null = pode enviar. */
export function erroDoFormulario({
  categoria,
  descricao,
  arquivos,
}: {
  categoria: string;
  descricao: string;
  arquivos: readonly ArquivoMedido[];
}): string | null {
  if (!categoriaChamado(categoria)) return MENSAGENS_FORM.categoria;
  const t = descricao.trim();
  if (t.length < 5) return MENSAGENS_FORM.descricaoCurta;
  if (t.length > MAX_DESCRICAO) return MENSAGENS_FORM.descricaoLonga;
  const erro = validarEvidencias(arquivos);
  if (erro) return erro;
  if (evidenciaObrigatoria(categoria) && arquivos.length === 0)
    return mensagemObrigatoria(categoria);
  return null;
}

const respostaEnvioSchema = z.object({ ok: z.boolean(), mensagem: z.string().min(1) });

/** Resposta do Route Handler no navegador; qualquer coisa fora do formato vira falha. */
export function lerRespostaEnvio(json: unknown): { ok: boolean; mensagem: string } {
  const r = respostaEnvioSchema.safeParse(json);
  return r.success ? r.data : { ok: false, mensagem: MENSAGEM_FALHA };
}

const sha256Schema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-f0-9]{64}$/, 'Código da evidência inválido. Anexe de novo.');

const entradaSchema = z
  .object({
    categoria: z.enum(NOMES_CATEGORIAS, { error: MENSAGENS_FORM.categoria }),
    descricao: z
      .string({ error: MENSAGENS_FORM.descricaoCurta })
      .trim()
      .min(5, MENSAGENS_FORM.descricaoCurta)
      .max(MAX_DESCRICAO, MENSAGENS_FORM.descricaoLonga),
    chave: z.string({ error: 'Formulário inválido. Recarregue a página.' }).trim().min(1).max(200),
    evidencias: z
      .array(z.object({ arquivo: z.instanceof(File), sha256: sha256Schema }))
      .max(MAX_EVIDENCIAS, MENSAGENS_EVIDENCIA.maximo),
  })
  .superRefine((e, ctx) => {
    const erro = validarEvidencias(e.evidencias.map((x) => x.arquivo));
    if (erro) ctx.addIssue({ code: 'custom', message: erro, path: ['evidencias'] });
    else if (evidenciaObrigatoria(e.categoria) && e.evidencias.length === 0)
      ctx.addIssue({
        code: 'custom',
        message: mensagemObrigatoria(e.categoria),
        path: ['evidencias'],
      });
  });

export interface RespostaEnvio {
  status: number;
  corpo: { ok: boolean; mensagem: string };
}

const falha = (status: number, mensagem: string): RespostaEnvio => ({
  status,
  corpo: { ok: false, mensagem },
});

const texto = (form: FormData, campo: string) => {
  const v = form.get(campo);
  return typeof v === 'string' ? v : undefined;
};

/** Lê o multipart: `evidencia` e `sha256` repetidos, na mesma ordem. */
function lerForm(form: FormData) {
  const arquivos = form.getAll('evidencia');
  const hashes = form.getAll('sha256');
  if (arquivos.length !== hashes.length) return null;
  return {
    categoria: texto(form, 'categoria'),
    descricao: texto(form, 'descricao'),
    chave: texto(form, 'chave'),
    evidencias: arquivos.map((arquivo, i) => ({ arquivo, sha256: hashes[i] })),
  };
}

function falhaDoContexto(ctx: Exclude<ContextoCampo, { tipo: 'ok' }>): RespostaEnvio {
  switch (ctx.tipo) {
    case 'sem_sessao':
      return falha(401, 'Sua sessão expirou. Entre de novo.');
    case 'sem_cadastro':
      return falha(
        403,
        'Seu usuário não está ligado a um cadastro de pessoa. Fale com a gestão de frota.',
      );
    case 'proibido':
      return falha(403, MENSAGEM_SEM_PERMISSAO);
    default:
      return falha(502, 'Não foi possível carregar seus dados. Tente de novo.');
  }
}

function falhaDaApi(e: unknown): RespostaEnvio {
  if (!(e instanceof ApiError)) return falha(502, MENSAGEM_FALHA);
  if (e.status === 401) return falha(401, 'Sua sessão expirou. Entre de novo.');
  if (e.status === 403) return falha(403, MENSAGEM_SEM_PERMISSAO);
  if (e.status === 413) return falha(413, MENSAGENS_EVIDENCIA.total);
  if (e.status === 400 || e.status === 422) return falha(422, e.message);
  return falha(502, e.message || MENSAGEM_FALHA);
}

/**
 * Abre o chamado do condutor. Veículo e `aberto_por` saem do contexto do servidor, nunca do
 * formulário. Sem logs: o corpo tem descrição e base64.
 */
export async function enviarChamado({
  form,
  sessao,
  obterCtx,
  api,
}: {
  form: FormData | null;
  sessao: AuthUser | null;
  obterCtx: () => Promise<ContextoCampo>;
  api: Pick<CampoApi, 'criarChamado'>;
}): Promise<RespostaEnvio> {
  if (!sessao) return falha(401, 'Sua sessão expirou. Entre de novo.');
  if (!can(sessao, 'chamados:criar')) return falha(403, MENSAGEM_SEM_PERMISSAO);

  const ctx = await obterCtx();
  if (ctx.tipo !== 'ok') return falhaDoContexto(ctx);
  const veiculo = ctx.veiculoAtual;
  if (!veiculo) return falha(409, 'Você não tem veículo vinculado ao seu cadastro.');
  if (travaApp(veiculo.situacao?.status ?? ctx.situacaoChecklist?.status))
    return falha(423, 'Veículo bloqueado até o checklist ser aprovado.');

  const bruto = form ? lerForm(form) : null;
  if (!bruto) return falha(400, 'Formulário inválido. Recarregue a página.');
  const r = entradaSchema.safeParse(bruto);
  if (!r.success) return falha(422, r.error.issues[0]?.message ?? 'Confira o formulário.');
  const { categoria, descricao, chave } = r.data;
  const cat = categoriaChamado(categoria)!;

  const evidencias = [];
  for (const { arquivo, sha256 } of r.data.evidencias) {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    if (sha256NoServidor(bytes) !== sha256)
      return falha(422, `A evidência ${arquivo.name} chegou diferente do anexado. Anexe de novo.`);
    evidencias.push({
      tipo: tipoEvidencia(arquivo.type)!,
      base64: base64NoServidor(bytes),
      mimetype: arquivo.type,
      sha256,
      nome: arquivo.name,
    });
  }
  // TODO(C5): a API de hoje só lê `foto`; vai a primeira evidência que ela aceita. A cópia
  // só vai se o corpo continuar dentro de 18 MB de arquivo (LIMITE_CORPO_JSON da API).
  const total = r.data.evidencias.reduce((t, e) => t + e.arquivo.size, 0);
  const candidata = r.data.evidencias.find((e) =>
    (MIMETYPES_FOTO_API as readonly string[]).includes(e.arquivo.type),
  );
  const cabeFoto = !!candidata && total + candidata.arquivo.size <= MAX_BYTES_TOTAL;
  const foto = cabeFoto ? evidencias.find((e) => e.sha256 === candidata.sha256) : undefined;

  const corpo = {
    veiculo_id: veiculo.id,
    aberto_por: ctx.condutorId,
    categoria,
    prioridade: cat.prioridade,
    descricao,
    origem: 'web' as const,
    evidencias,
    ...(foto
      ? { foto: { base64: foto.base64, mimetype: foto.mimetype, sha256: foto.sha256 } }
      : {}),
  };

  try {
    const chamado = await api.criarChamado(corpo, chave);
    return {
      status: 201,
      corpo: {
        ok: true,
        mensagem: mensagemSucesso(protocoloDoChamado(chamado), evidencias.length, cat.prazoDias),
      },
    };
  } catch (e) {
    return falhaDaApi(e);
  }
}
