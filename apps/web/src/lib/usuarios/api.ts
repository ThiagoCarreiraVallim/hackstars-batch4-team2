// Cliente da API de usuários (apps/api). Roda só no servidor: o token do Logto não vai ao
// navegador. A resposta é validada com zod antes de ser usada (R7). A API NestJS fala JSON em
// snake_case (ADR 0005); o mapeamento para camelCase fica aqui.
import { ROLES } from '@frota/auth';
import { z } from 'zod';

export const usuarioSchema = z
  .object({
    id: z.string(),
    username: z.string().nullable(),
    nome: z.string().nullable(),
    email: z.string().nullable(),
    /** WhatsApp do agente, sempre mascarado pela API. */
    telefone: z.string().nullable().default(null),
    suspenso: z.boolean(),
    papeis: z.array(z.enum(ROLES)),
    ultimo_acesso_em: z.string().nullable(),
    criado_em: z.string().nullable(),
  })
  .transform(({ ultimo_acesso_em, criado_em, ...resto }) => ({
    ...resto,
    ultimoAcessoEm: ultimo_acesso_em,
    criadoEm: criado_em,
  }));
export type Usuario = z.output<typeof usuarioSchema>;

const listaSchema = z.object({ itens: z.array(usuarioSchema), total: z.number() });
const setoresSchema = z.array(z.object({ id: z.string(), nome: z.string(), ativo: z.boolean() }));
export type ListaUsuarios = z.output<typeof listaSchema>;

export interface NovoUsuarioDados {
  username: string;
  nome: string;
  email?: string;
  /** WhatsApp do agente em E.164. */
  telefone?: string;
  senha: string;
  papeis: string[];
}

export interface AlteracaoUsuarioDados {
  nome?: string;
  email?: string | null;
  /** E.164; null remove. */
  telefone?: string | null;
  senha?: string;
  suspenso?: boolean;
  papeis?: string[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Erro do NestJS: `{ message }` (texto ou lista) e, na validação, `erros: [{ campo, mensagem }]`. */
export function mensagemDeErro(corpo: unknown): string | undefined {
  const { message, erros } = (corpo ?? {}) as {
    message?: string | string[];
    erros?: { campo: string; mensagem: string }[];
  };
  if (Array.isArray(erros) && erros.length > 0) {
    return erros.map((e) => `${e.campo}: ${e.mensagem}`).join('; ');
  }
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : undefined;
}

export class UsuariosApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async listar(
    opts: { busca?: string; pagina?: number; porPagina?: number } = {},
  ): Promise<ListaUsuarios> {
    const query = new URLSearchParams();
    if (opts.busca) query.set('busca', opts.busca);
    if (opts.pagina) query.set('pagina', String(opts.pagina));
    if (opts.porPagina) query.set('por_pagina', String(opts.porPagina));
    const texto = query.toString();
    return listaSchema.parse(await this.chamar('GET', `/usuarios${texto ? `?${texto}` : ''}`));
  }

  async buscar(id: string): Promise<Usuario> {
    return usuarioSchema.parse(await this.chamar('GET', `/usuarios/${encodeURIComponent(id)}`));
  }

  async criar(dados: NovoUsuarioDados): Promise<Usuario> {
    return usuarioSchema.parse(await this.chamar('POST', '/usuarios', dados));
  }

  async atualizar(id: string, dados: AlteracaoUsuarioDados): Promise<Usuario> {
    return usuarioSchema.parse(
      await this.chamar('PATCH', `/usuarios/${encodeURIComponent(id)}`, dados),
    );
  }

  /** C4: setores que o gestor de filial acompanha (ids). */
  async departamentos(id: string): Promise<string[]> {
    const lista = setoresSchema.parse(
      await this.chamar('GET', `/usuarios/${encodeURIComponent(id)}/departamentos`),
    );
    return lista.map((s) => s.id);
  }

  async definirDepartamentos(id: string, departamentoIds: string[]): Promise<void> {
    setoresSchema.parse(
      await this.chamar('PUT', `/usuarios/${encodeURIComponent(id)}/departamentos`, {
        departamento_ids: departamentoIds,
      }),
    );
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
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    return json;
  }
}
