// Cliente da API de usuários (apps/api). Roda só no servidor: o token do Logto não vai ao
// navegador. A resposta é validada com zod antes de ser usada (R7).
import { ROLES } from '@frota/auth';
import { z } from 'zod';

export const usuarioSchema = z.object({
  id: z.string(),
  username: z.string().nullable(),
  nome: z.string().nullable(),
  email: z.string().nullable(),
  suspenso: z.boolean(),
  papeis: z.array(z.enum(ROLES)),
  ultimoAcessoEm: z.string().nullable(),
  criadoEm: z.string(),
});
export type Usuario = z.infer<typeof usuarioSchema>;

const listaSchema = z.object({ itens: z.array(usuarioSchema), total: z.number() });
export type ListaUsuarios = z.infer<typeof listaSchema>;

export interface NovoUsuarioDados {
  username: string;
  nome: string;
  email?: string;
  senha: string;
  papeis: string[];
}

export interface AlteracaoUsuarioDados {
  nome?: string;
  email?: string | null;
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
    if (opts.porPagina) query.set('porPagina', String(opts.porPagina));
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
    const json = (await res.json().catch(() => ({}))) as { erro?: string };
    if (!res.ok) throw new ApiError(res.status, json.erro ?? `Falha na API (${res.status})`);
    return json;
  }
}
