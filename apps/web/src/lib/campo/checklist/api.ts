// Cliente da API (apps/api) para o checklist do /campo. Roda só no servidor do Next: o token
// do Logto não vai ao navegador. Respostas validadas com zod (R7); a API fala snake_case.
// Mesmo padrão de lib/usuarios (urlDaApi e token do recurso da API).
import { z } from 'zod';
import { getLogtoConfig } from '../../logto';
import { sessaoSimuladaAtiva } from '../../sessao';
import { ApiError } from '../../usuarios/api';
import { urlDaApi } from '../../usuarios/cliente';
import { preValidacaoSchema, type PreValidacao } from './pre-validacao';

export { ApiError };

export const meSchema = z
  .object({ condutor_id: z.string().nullish(), nome: z.string().nullish() })
  .transform((m) => ({ condutorId: m.condutor_id ?? null, nome: m.nome ?? null }));

export const veiculoSchema = z
  .object({ id: z.string(), placa: z.string(), modelo: z.string().nullish(), km_atual: z.number() })
  .transform((v) => ({ id: v.id, placa: v.placa, modelo: v.modelo ?? null, kmAtual: v.km_atual }));
export type VeiculoCampo = z.output<typeof veiculoSchema>;

export const modeloSchema = z
  .object({
    id: z.string(),
    versao: z.number(),
    nome: z.string(),
    fotos: z.array(
      z.object({
        /** checklist_fotos_exigidas.id (foto_exigida_id da pré-validação). */
        id: z
          .string()
          .nullish()
          .transform((v) => v ?? null),
        posicao: z.string(),
        rotulo: z.string(),
        instrucao: z.string(),
        obrigatoria: z.boolean(),
        ordem: z.number(),
      }),
    ),
    perguntas: z.array(
      z.object({
        codigo: z.string(),
        rotulo: z.string(),
        problema_quando: z.enum(['sim', 'nao']),
        abre_chamado: z.boolean(),
        categoria_chamado: z.string().nullable(),
      }),
    ),
    itens: z.array(z.object({ codigo: z.string(), rotulo: z.string(), bloco: z.string() })),
  })
  .transform((m) => ({
    id: m.id,
    versao: m.versao,
    nome: m.nome,
    fotos: [...m.fotos].sort((a, b) => a.ordem - b.ordem),
    perguntas: m.perguntas.map((p) => ({
      codigo: p.codigo,
      rotulo: p.rotulo,
      problemaQuando: p.problema_quando,
      abreChamado: p.abre_chamado,
      categoriaChamado: p.categoria_chamado,
    })),
    itens: m.itens,
  }));
export type ModeloCampo = z.output<typeof modeloSchema>;

export const respostaChecklistSchema = z
  .object({
    id: z.string(),
    km: z.number().nullable(),
    liberacao: z
      .object({ cartao: z.enum(['liberado', 'mantido']), motivo: z.string(), prime: z.boolean() })
      .nullish(),
    chamados_abertos: z
      .array(z.object({ id: z.string(), categoria: z.string(), protocolo: z.string().nullable() }))
      .nullish(),
    fotos: z.array(z.object({ id: z.string(), posicao: z.string() })).default([]),
    /** C2 (#60): no_prazo | em_aprovacao | aprovado_*. */
    prazo_situacao: z.string().nullish(),
    aprovacao_ate: z.coerce.date().nullish(),
  })
  .transform((r) => ({
    id: r.id,
    km: r.km,
    liberacao: r.liberacao ?? null,
    chamadosAbertos: r.chamados_abertos ?? [],
    fotos: r.fotos,
    prazoSituacao: r.prazo_situacao ?? null,
    aprovacaoAte: r.aprovacao_ate ?? null,
  }));
export type RespostaChecklist = z.output<typeof respostaChecklistSchema>;

const ultimoSchema = z.array(z.object({ realizado_em: z.coerce.date() }));

function mensagemDeErro(corpo: unknown): string | undefined {
  const { message } = (corpo ?? {}) as { message?: string | string[] };
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : undefined;
}

export class ChecklistCampoApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async me() {
    return meSchema.parse(await this.chamar('GET', '/me'));
  }

  async veiculosDoCondutor(condutorId: string): Promise<VeiculoCampo[]> {
    const q = new URLSearchParams({ condutor_id: condutorId });
    return z.array(veiculoSchema).parse(await this.chamar('GET', `/veiculos?${q}`));
  }

  async veiculo(id: string): Promise<VeiculoCampo | null> {
    const v = await this.talvez('GET', `/veiculos/${encodeURIComponent(id)}`);
    return v === null ? null : veiculoSchema.parse(v);
  }

  async modeloVigente(): Promise<ModeloCampo | null> {
    const m = await this.talvez('GET', '/checklist-modelos/vigente');
    return m === null ? null : modeloSchema.parse(m);
  }

  /** C2. null = rota ainda não existe (404). */
  async semana(veiculoId: string): Promise<unknown[] | null> {
    const q = new URLSearchParams({ veiculo_id: veiculoId });
    const r = await this.talvez('GET', `/checklists/semana?${q}`);
    return r === null ? null : z.array(z.unknown()).parse(r);
  }

  async ultimoChecklistEm(veiculoId: string): Promise<Date | null> {
    const q = new URLSearchParams({ veiculo_id: veiculoId, limite: '1' });
    const [ultimo] = ultimoSchema.parse(await this.chamar('GET', `/checklists?${q}`));
    return ultimo?.realizado_em ?? null;
  }

  async criarChecklist(corpo: unknown, chave: string): Promise<RespostaChecklist> {
    return respostaChecklistSchema.parse(
      await this.chamar('POST', '/checklists', corpo, { 'idempotency-key': chave }),
    );
  }

  /** null = rota da validação por IA ainda não existe (404). */
  validacao(checklistId: string): Promise<unknown> {
    return this.talvez('GET', `/checklists/${encodeURIComponent(checklistId)}/validacao`);
  }

  async enviarFoto(checklistId: string, form: FormData): Promise<{ id: string; posicao: string }> {
    return z
      .object({ id: z.string(), posicao: z.string() })
      .parse(
        await this.chamar('POST', `/checklists/${encodeURIComponent(checklistId)}/fotos`, form),
      );
  }

  /** #86: análise da foto logo depois da captura (nada é gravado). */
  async preValidarFoto(form: FormData): Promise<PreValidacao> {
    return preValidacaoSchema.parse(
      await this.chamar('POST', '/checklists/fotos/pre-validacao', form),
    );
  }

  async corrigirKm(checklistId: string, km: number, fonte: 'ia' | 'condutor') {
    return z.object({ id: z.string(), km: z.number(), fonte: z.string() }).parse(
      await this.chamar('PATCH', `/checklists/${encodeURIComponent(checklistId)}/km`, {
        km,
        fonte,
      }),
    );
  }

  private async talvez(metodo: string, caminho: string): Promise<unknown> {
    try {
      return await this.chamar(metodo, caminho);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  private async chamar(
    metodo: string,
    caminho: string,
    corpo?: unknown,
    extras: Record<string, string> = {},
  ): Promise<unknown> {
    const token = await this.obterToken();
    const multipart = corpo instanceof FormData;
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(corpo === undefined || multipart ? {} : { 'content-type': 'application/json' }),
          ...extras,
        },
        body: corpo === undefined ? undefined : multipart ? corpo : JSON.stringify(corpo),
      });
    } catch {
      throw new ApiError(502, 'Não foi possível falar com o servidor. Tente de novo.');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    return json;
  }
}

type Env = Record<string, string | undefined>;

export function criarChecklistApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): ChecklistCampoApi {
  return new ChecklistCampoApi(urlDaApi(env), obterToken, http);
}

/** `acao` = Server Action / Route Handler; `pagina` = Server Component. */
export function obterChecklistApi(contexto: 'pagina' | 'acao'): ChecklistCampoApi {
  return criarChecklistApi(async () => {
    if (sessaoSimuladaAtiva()) return undefined;
    const config = getLogtoConfig();
    const recurso = process.env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return contexto === 'acao'
      ? logto.getAccessToken(config, recurso)
      : logto.getAccessTokenRSC(config, recurso);
  });
}

/** condutor_id do GET /me; na sessão simulada (dev), SESSAO_SIMULADA_CONDUTOR_ID. */
export async function condutorAtual(api: Pick<ChecklistCampoApi, 'me'>, env: Env = process.env) {
  const me = await api.me();
  if (me.condutorId) return me.condutorId;
  return sessaoSimuladaAtiva(env) ? env.SESSAO_SIMULADA_CONDUTOR_ID || null : null;
}
