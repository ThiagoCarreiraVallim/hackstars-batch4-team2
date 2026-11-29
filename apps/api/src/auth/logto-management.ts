// Cliente mínimo da Management API do Logto (app machine-to-machine).
// Logto OSS: o recurso da Management API do tenant default é fixo.
// Usado pelo JIT/POST /auth/sincronizar (leitura) e pela gestão de usuários (/usuarios).
import {
  BadGatewayException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
  type HttpException,
} from '@nestjs/common';
import { logtoInterno, type Config } from '../config/config';

const RECURSO_MANAGEMENT = 'https://default.logto.app/api';
const POR_PAGINA = 100;

export interface UsuarioLogto {
  id: string;
  username: string | null;
  primaryEmail: string | null;
  primaryPhone: string | null;
  name: string | null;
  isSuspended?: boolean;
  /** Epoch em ms. */
  lastSignInAt?: number | null;
  /** Epoch em ms. */
  createdAt?: number;
}

export interface PapelLogto {
  id: string;
  name: string;
}

export interface NovoUsuarioLogto {
  username: string;
  name: string;
  password: string;
  primaryEmail?: string;
  /** Só dígitos com DDI (ex.: 5565999990001), como o Logto aceita. */
  primaryPhone?: string;
  customData?: Record<string, unknown>;
}

/** Resultado de check-password: códigos do Logto (password_rejected.*) que falharam. */
export interface ChecagemSenha {
  ok: boolean;
  codigos: string[];
}

type Consulta = Record<string, string | number | undefined>;

/** Códigos de erro do Logto que viram mensagem para quem usa a tela. */
const ERROS_CONHECIDOS: Record<string, () => HttpException> = {
  'user.username_already_in_use': () => new ConflictException('Nome de usuário já em uso.'),
  'user.email_already_in_use': () => new ConflictException('E-mail já em uso.'),
  'user.phone_already_in_use': () => new ConflictException('Este WhatsApp já é de outro usuário.'),
  'user.password_policy_violation': () =>
    new UnprocessableEntityException('Senha fraca: use letras, números e 8+ caracteres.'),
};

export class LogtoManagement {
  private token: { valor: string; expiraEm: number } | null = null;

  constructor(
    private readonly config: Config,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly agora: () => number = Date.now,
  ) {}

  get configurado(): boolean {
    return Boolean(this.config.LOGTO_M2M_APP_ID && this.config.LOGTO_M2M_APP_SECRET);
  }

  private async chamarLogto(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetchFn(url, init);
    } catch {
      throw new BadGatewayException('Logto indisponível.');
    }
  }

  private async obterToken(): Promise<string> {
    if (this.token && this.token.expiraEm > this.agora()) return this.token.valor;
    if (!this.configurado) {
      throw new ServiceUnavailableException(
        'Credenciais M2M do Logto ausentes: configure LOGTO_M2M_APP_ID e LOGTO_M2M_APP_SECRET.',
      );
    }
    const basic = Buffer.from(
      `${this.config.LOGTO_M2M_APP_ID}:${this.config.LOGTO_M2M_APP_SECRET}`,
    ).toString('base64');
    const resposta = await this.chamarLogto(`${logtoInterno(this.config)}/oidc/token`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${basic}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        resource: RECURSO_MANAGEMENT,
        scope: 'all',
      }),
    });
    if (!resposta.ok) {
      throw new BadGatewayException(`Logto recusou o token M2M (${resposta.status}).`);
    }
    const corpo = (await resposta.json()) as { access_token: string; expires_in?: number };
    // renova 60 s antes de expirar
    const validadeMs = ((corpo.expires_in ?? 3600) - 60) * 1000;
    this.token = { valor: corpo.access_token, expiraEm: this.agora() + validadeMs };
    return corpo.access_token;
  }

  /**
   * Chamada genérica à Management API. Erros do Logto viram exceções HTTP do Nest
   * (404, 409, 422 ou 502); `total` vem do cabeçalho `total-number` das listas.
   */
  async requisitar<T>(
    metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    caminho: string,
    opcoes: { consulta?: Consulta; corpo?: unknown } = {},
  ): Promise<{ dados: T; total: number | null }> {
    const url = new URL(`${logtoInterno(this.config)}/api${caminho}`);
    for (const [chave, valor] of Object.entries(opcoes.consulta ?? {})) {
      if (valor !== undefined) url.searchParams.set(chave, String(valor));
    }
    const resposta = await this.cru(metodo, url.toString(), opcoes.corpo);
    if (!resposta.ok) throw await this.erroDe(resposta, metodo, caminho);
    const texto = resposta.status === 204 ? '' : await resposta.text();
    const total = resposta.headers.get('total-number');
    return {
      dados: (texto ? JSON.parse(texto) : undefined) as T,
      total: total === null ? null : Number(total),
    };
  }

  private async cru(metodo: string, url: string, corpo?: unknown): Promise<Response> {
    const comCorpo = corpo !== undefined;
    return this.chamarLogto(url, {
      method: metodo,
      headers: {
        authorization: `Bearer ${await this.obterToken()}`,
        ...(comCorpo ? { 'content-type': 'application/json' } : {}),
      },
      body: comCorpo ? JSON.stringify(corpo) : undefined,
    });
  }

  private async erroDe(resposta: Response, metodo: string, caminho: string) {
    const corpo = (await resposta.json().catch(() => ({}))) as {
      code?: string;
      message?: string;
    };
    if (resposta.status === 404) return new NotFoundException('Usuário não encontrado.');
    const conhecido = corpo.code ? ERROS_CONHECIDOS[corpo.code] : undefined;
    if (conhecido) return conhecido();
    if (resposta.status === 400 || resposta.status === 422) {
      return new UnprocessableEntityException(
        `Logto recusou os dados: ${corpo.message ?? resposta.status}.`,
      );
    }
    return new BadGatewayException(`Logto ${metodo} ${caminho} → ${resposta.status}.`);
  }

  private async api<T>(caminho: string, consulta?: Consulta): Promise<T> {
    return (await this.requisitar<T>('GET', caminho, { consulta })).dados;
  }

  usuario(id: string): Promise<UsuarioLogto> {
    return this.api<UsuarioLogto>(`/users/${encodeURIComponent(id)}`);
  }

  async listarUsuarios(): Promise<UsuarioLogto[]> {
    const todos: UsuarioLogto[] = [];
    for (let pagina = 1; ; pagina++) {
      const lote = await this.api<UsuarioLogto[]>('/users', {
        page: pagina,
        page_size: POR_PAGINA,
      });
      todos.push(...lote);
      if (lote.length < POR_PAGINA) return todos;
    }
  }

  /** Uma página de usuários, com busca por trecho (username, nome, e-mail, telefone). */
  async buscarUsuarios(opcoes: {
    busca?: string;
    pagina: number;
    porPagina: number;
  }): Promise<{ usuarios: UsuarioLogto[]; total: number }> {
    const { dados, total } = await this.requisitar<UsuarioLogto[]>('GET', '/users', {
      consulta: {
        page: opcoes.pagina,
        page_size: opcoes.porPagina,
        search: opcoes.busca ? `%${opcoes.busca}%` : undefined,
      },
    });
    return { usuarios: dados, total: total ?? dados.length };
  }

  async criarUsuario(novo: NovoUsuarioLogto): Promise<UsuarioLogto> {
    return (await this.requisitar<UsuarioLogto>('POST', '/users', { corpo: novo })).dados;
  }

  /** `primaryEmail: null` remove o e-mail; `primaryPhone: null` remove o telefone. */
  async alterarUsuario(
    id: string,
    dados: { name?: string; primaryEmail?: string | null; primaryPhone?: string | null },
  ): Promise<void> {
    await this.requisitar('PATCH', `/users/${encodeURIComponent(id)}`, { corpo: dados });
  }

  async alterarSenha(id: string, senha: string): Promise<void> {
    await this.requisitar('PATCH', `/users/${encodeURIComponent(id)}/password`, {
      corpo: { password: senha },
    });
  }

  /** POST /users/:id/password/verify: 204 = confere, 422 = não confere. */
  async verificarSenha(id: string, senha: string): Promise<boolean> {
    const caminho = `/users/${encodeURIComponent(id)}/password/verify`;
    const resposta = await this.cru('POST', `${logtoInterno(this.config)}/api${caminho}`, {
      password: senha,
    });
    if (resposta.status === 204) return true;
    if (resposta.status === 422) return false;
    throw await this.erroDe(resposta, 'POST', caminho);
  }

  /** Política de senha da tela de login (check-password), sem gravar nada. */
  async checarPoliticaSenha(senha: string, userId?: string): Promise<ChecagemSenha> {
    const caminho = '/sign-in-exp/default/check-password';
    const resposta = await this.cru('POST', `${logtoInterno(this.config)}/api${caminho}`, {
      password: senha,
      ...(userId ? { userId } : {}),
    });
    if (!resposta.ok && resposta.status !== 400) throw await this.erroDe(resposta, 'POST', caminho);
    const corpo = (await resposta.json().catch(() => ({}))) as {
      result?: boolean;
      issues?: { code?: string }[];
      data?: { issues?: { code?: string }[] };
    };
    const issues = corpo.issues ?? corpo.data?.issues ?? [];
    const codigos = issues.map((i) => i.code ?? '').filter(Boolean);
    return { ok: resposta.ok && corpo.result !== false && codigos.length === 0, codigos };
  }

  /**
   * Desbloqueia o identificador no sentinel (POST /sentinel-activities/delete). Devolve
   * false se a versão do Logto não tiver o endpoint (404), para a tela avisar do prazo.
   */
  async desbloquear(username: string): Promise<boolean> {
    const caminho = '/sentinel-activities/delete';
    const resposta = await this.cru('POST', `${logtoInterno(this.config)}/api${caminho}`, {
      targetType: 'User',
      targets: [username],
    });
    if (resposta.ok) return true;
    if (resposta.status === 404 || resposta.status === 405) return false;
    throw await this.erroDe(resposta, 'POST', caminho);
  }

  async definirSuspensao(id: string, suspenso: boolean): Promise<void> {
    await this.requisitar('PATCH', `/users/${encodeURIComponent(id)}/is-suspended`, {
      corpo: { isSuspended: suspenso },
    });
  }

  async excluirUsuario(id: string): Promise<void> {
    await this.requisitar('DELETE', `/users/${encodeURIComponent(id)}`);
  }

  papeisCompletosDoUsuario(id: string): Promise<PapelLogto[]> {
    return this.api<PapelLogto[]>(`/users/${encodeURIComponent(id)}/roles`);
  }

  async papeisDoUsuario(id: string): Promise<string[]> {
    return (await this.papeisCompletosDoUsuario(id)).map((p) => p.name);
  }

  /** Todos os papéis do tenant (para traduzir nome em id). */
  catalogoDePapeis(): Promise<PapelLogto[]> {
    return this.api<PapelLogto[]>('/roles', { page_size: POR_PAGINA });
  }

  async atribuirPapeis(id: string, roleIds: string[]): Promise<void> {
    await this.requisitar('POST', `/users/${encodeURIComponent(id)}/roles`, {
      corpo: { roleIds },
    });
  }

  async removerPapel(id: string, roleId: string): Promise<void> {
    await this.requisitar(
      'DELETE',
      `/users/${encodeURIComponent(id)}/roles/${encodeURIComponent(roleId)}`,
    );
  }
}
