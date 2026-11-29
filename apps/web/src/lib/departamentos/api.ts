// Cliente da API de departamentos e setores dos gestores (C4). Só no servidor: o token do
// Logto não vai ao navegador. Respostas validadas com zod (R7); a API fala snake_case.
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export const departamentoSchema = z.object({
  id: z.string(),
  codigo: z.string(),
  nome: z.string(),
  ativo: z.boolean(),
  pessoas: z.number().int(),
  veiculos: z.number().int(),
});
export type Departamento = z.output<typeof departamentoSchema>;

export const setorSchema = z.object({ id: z.string(), nome: z.string(), ativo: z.boolean() });
export type Setor = z.output<typeof setorSchema>;

const opcaoSchema = z.object({ id: z.string(), nome: z.string() });
export type OpcaoArea = z.output<typeof opcaoSchema>;

export const gestorFilialSchema = z
  .object({
    usuario_id: z.string(),
    logto_id: z.string(),
    nome: z.string().nullable(),
    filial: opcaoSchema.nullable(),
    departamentos: z.array(setorSchema),
  })
  .transform(({ usuario_id, logto_id, ...resto }) => ({
    ...resto,
    usuarioId: usuario_id,
    logtoId: logto_id,
  }));
export type GestorFilial = z.output<typeof gestorFilialSchema>;

export const meEscopoSchema = z
  .object({
    empresa_ids: z.array(z.string()).nullable(),
    filial_ids: z.array(z.string()).nullable(),
    departamento_ids: z.array(z.string()).nullable(),
    filiais: z.array(opcaoSchema),
    departamentos: z.array(opcaoSchema),
  })
  .transform((r) => ({
    empresaIds: r.empresa_ids,
    filialIds: r.filial_ids,
    departamentoIds: r.departamento_ids,
    filiais: r.filiais,
    departamentos: r.departamentos,
  }));
export type MeEscopo = z.output<typeof meEscopoSchema>;

/** 409 da API ao descontinuar departamento em uso sem `confirmar`. */
const emUsoSchema = z.object({
  codigo: z.literal('departamento_em_uso'),
  pessoas: z.number(),
  veiculos: z.number(),
});

/** Erro da API com o corpo (ex.: `departamento_em_uso`, com pessoas e veículos). */
export class DepartamentoApiError extends ApiError {
  constructor(
    status: number,
    message: string,
    readonly emUso: { pessoas: number; veiculos: number } | null = null,
  ) {
    super(status, message);
    this.name = 'DepartamentoApiError';
  }
}

function mensagem(corpo: unknown, status: number): string {
  const { message } = (corpo ?? {}) as { message?: string | string[] };
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : `Falha na API (${status})`;
}

export class DepartamentosApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async listar(opts: { incluirInativos?: boolean } = {}): Promise<Departamento[]> {
    const q = opts.incluirInativos ? '?incluir_inativos=1' : '';
    return departamentoSchema.array().parse(await this.chamar('GET', `/departamentos${q}`));
  }

  async criar(nome: string): Promise<Departamento> {
    return departamentoSchema.parse(await this.chamar('POST', '/departamentos', { nome }));
  }

  async atualizar(
    id: string,
    dados: { nome?: string; ativo?: boolean; confirmar?: boolean },
  ): Promise<Departamento> {
    return departamentoSchema.parse(
      await this.chamar('PATCH', `/departamentos/${encodeURIComponent(id)}`, dados),
    );
  }

  async gestoresFilial(): Promise<GestorFilial[]> {
    return gestorFilialSchema.array().parse(await this.chamar('GET', '/gestores-filial'));
  }

  async setores(logtoId: string): Promise<Setor[]> {
    return setorSchema
      .array()
      .parse(await this.chamar('GET', `/usuarios/${encodeURIComponent(logtoId)}/departamentos`));
  }

  async definirSetores(logtoId: string, departamentoIds: string[]): Promise<Setor[]> {
    return setorSchema.array().parse(
      await this.chamar('PUT', `/usuarios/${encodeURIComponent(logtoId)}/departamentos`, {
        departamento_ids: departamentoIds,
      }),
    );
  }

  async meuEscopo(): Promise<MeEscopo> {
    return meEscopoSchema.parse(await this.chamar('GET', '/me/escopo'));
  }

  private async chamar(metodo: string, caminho: string, corpo?: unknown): Promise<unknown> {
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch {
      throw new DepartamentoApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      const emUso = emUsoSchema.safeParse(json);
      throw new DepartamentoApiError(
        res.status,
        mensagem(json, res.status),
        emUso.success ? { pessoas: emUso.data.pessoas, veiculos: emUso.data.veiculos } : null,
      );
    }
    return json;
  }
}
