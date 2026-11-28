// Cliente mínimo da Management API do Logto (app machine-to-machine).
// Logto OSS: o recurso da Management API do tenant default é fixo.
import { logtoInterno, type Config } from '../config/config';

const RECURSO_MANAGEMENT = 'https://default.logto.app/api';
const POR_PAGINA = 100;

export interface UsuarioLogto {
  id: string;
  username: string | null;
  primaryEmail: string | null;
  primaryPhone: string | null;
  name: string | null;
}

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

  private async obterToken(): Promise<string> {
    if (this.token && this.token.expiraEm > this.agora()) return this.token.valor;
    if (!this.configurado) throw new Error('Credenciais M2M do Logto ausentes.');
    const basic = Buffer.from(
      `${this.config.LOGTO_M2M_APP_ID}:${this.config.LOGTO_M2M_APP_SECRET}`,
    ).toString('base64');
    const resposta = await this.fetchFn(`${logtoInterno(this.config)}/oidc/token`, {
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
    if (!resposta.ok) throw new Error(`Logto recusou o token M2M (${resposta.status}).`);
    const corpo = (await resposta.json()) as { access_token: string; expires_in?: number };
    // renova 60 s antes de expirar
    const validadeMs = ((corpo.expires_in ?? 3600) - 60) * 1000;
    this.token = { valor: corpo.access_token, expiraEm: this.agora() + validadeMs };
    return corpo.access_token;
  }

  private async api<T>(caminho: string): Promise<T> {
    const resposta = await this.fetchFn(`${logtoInterno(this.config)}/api${caminho}`, {
      headers: { authorization: `Bearer ${await this.obterToken()}` },
    });
    if (!resposta.ok) throw new Error(`Logto GET ${caminho} → ${resposta.status}.`);
    return (await resposta.json()) as T;
  }

  usuario(id: string): Promise<UsuarioLogto> {
    return this.api<UsuarioLogto>(`/users/${encodeURIComponent(id)}`);
  }

  async listarUsuarios(): Promise<UsuarioLogto[]> {
    const todos: UsuarioLogto[] = [];
    for (let pagina = 1; ; pagina++) {
      const lote = await this.api<UsuarioLogto[]>(`/users?page=${pagina}&page_size=${POR_PAGINA}`);
      todos.push(...lote);
      if (lote.length < POR_PAGINA) return todos;
    }
  }

  async papeisDoUsuario(id: string): Promise<string[]> {
    const papeis = await this.api<{ name: string }[]>(`/users/${encodeURIComponent(id)}/roles`);
    return papeis.map((p) => p.name);
  }
}
