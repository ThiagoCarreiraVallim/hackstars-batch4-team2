import { isRole, type Role } from '@frota/auth';
import type { LogtoManagementClient } from '../lib/logto-management.client';

export interface Usuario {
  id: string;
  username: string | null;
  nome: string | null;
  email: string | null;
  suspenso: boolean;
  papeis: Role[];
  ultimoAcessoEm: string | null;
  criadoEm: string;
}

export interface ListaUsuarios {
  itens: Usuario[];
  total: number;
}

export interface NovoUsuario {
  username: string;
  nome: string;
  email?: string;
  senha: string;
}

export interface AlteracaoUsuario {
  nome?: string;
  /** null remove o e-mail. */
  email?: string | null;
}

interface LogtoUser {
  id: string;
  username: string | null;
  name: string | null;
  primaryEmail: string | null;
  isSuspended?: boolean;
  lastSignInAt?: number | null;
  createdAt: number;
}

interface LogtoRole {
  id: string;
  name: string;
}

const iso = (ms: number | null | undefined) => (ms ? new Date(ms).toISOString() : null);

/** Persistência dos usuários: eles vivem no Logto, não no Postgres. */
export class UsuarioRepository {
  constructor(private readonly logto: Pick<LogtoManagementClient, 'request'>) {}

  async listar(opts: {
    busca?: string;
    pagina: number;
    porPagina: number;
  }): Promise<ListaUsuarios> {
    const { dados, total } = await this.logto.request<LogtoUser[]>('GET', '/users', {
      query: {
        page: opts.pagina,
        page_size: opts.porPagina,
        search: opts.busca ? `%${opts.busca}%` : undefined,
      },
    });
    const itens = await Promise.all(dados.map(async (u) => this.montar(u)));
    return { itens, total: total ?? itens.length };
  }

  async buscarPorId(id: string): Promise<Usuario> {
    const { dados } = await this.logto.request<LogtoUser>(
      'GET',
      `/users/${encodeURIComponent(id)}`,
    );
    return this.montar(dados);
  }

  async criar(novo: NovoUsuario): Promise<Usuario> {
    const { dados } = await this.logto.request<LogtoUser>('POST', '/users', {
      body: {
        username: novo.username,
        name: novo.nome,
        password: novo.senha,
        ...(novo.email ? { primaryEmail: novo.email } : {}),
      },
    });
    return this.montar(dados);
  }

  async atualizar(id: string, dados: AlteracaoUsuario): Promise<void> {
    const body: Record<string, unknown> = {};
    if (dados.nome !== undefined) body.name = dados.nome;
    if (dados.email !== undefined) body.primaryEmail = dados.email;
    if (Object.keys(body).length === 0) return;
    await this.logto.request('PATCH', `/users/${encodeURIComponent(id)}`, { body });
  }

  async definirSenha(id: string, senha: string): Promise<void> {
    await this.logto.request('PATCH', `/users/${encodeURIComponent(id)}/password`, {
      body: { password: senha },
    });
  }

  async definirSuspenso(id: string, suspenso: boolean): Promise<void> {
    await this.logto.request('PATCH', `/users/${encodeURIComponent(id)}/is-suspended`, {
      body: { isSuspended: suspenso },
    });
  }

  async excluir(id: string): Promise<void> {
    await this.logto.request('DELETE', `/users/${encodeURIComponent(id)}`);
  }

  /** Deixa o usuário com exatamente estes papéis (só adiciona e remove a diferença). */
  async definirPapeis(id: string, papeis: readonly Role[]): Promise<void> {
    const [atuais, catalogo] = await Promise.all([this.papeisDe(id), this.catalogoDePapeis()]);
    const base = `/users/${encodeURIComponent(id)}/roles`;
    const desejados = new Set<string>(papeis);
    const faltam = papeis.filter((p) => !atuais.some((a) => a.name === p));
    const sobram = atuais.filter((a) => !desejados.has(a.name));
    if (faltam.length > 0) {
      const roleIds = faltam.map((nome) => {
        const role = catalogo.get(nome);
        if (!role)
          throw new Error(`Papel "${nome}" não existe no Logto. Rode pnpm logto:bootstrap.`);
        return role.id;
      });
      await this.logto.request('POST', base, { body: { roleIds } });
    }
    for (const role of sobram) await this.logto.request('DELETE', `${base}/${role.id}`);
  }

  private async montar(u: LogtoUser): Promise<Usuario> {
    const papeis = (await this.papeisDe(u.id)).map((r) => r.name).filter(isRole);
    return {
      id: u.id,
      username: u.username,
      nome: u.name,
      email: u.primaryEmail,
      suspenso: u.isSuspended ?? false,
      papeis,
      ultimoAcessoEm: iso(u.lastSignInAt),
      criadoEm: iso(u.createdAt)!,
    };
  }

  private async papeisDe(id: string): Promise<LogtoRole[]> {
    const { dados } = await this.logto.request<LogtoRole[]>(
      'GET',
      `/users/${encodeURIComponent(id)}/roles`,
      { query: { page_size: 100 } },
    );
    return dados;
  }

  private async catalogoDePapeis(): Promise<Map<string, LogtoRole>> {
    const { dados } = await this.logto.request<LogtoRole[]>('GET', '/roles', {
      query: { page_size: 100 },
    });
    return new Map(dados.map((r) => [r.name, r]));
  }
}
