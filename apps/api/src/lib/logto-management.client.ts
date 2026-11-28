import { HttpError } from './errors';

export interface LogtoManagementOptions {
  endpoint: string;
  appId: string;
  appSecret: string;
  fetch?: typeof fetch;
  agora?: () => number;
}

export interface LogtoResponse<T> {
  dados: T;
  /** Cabeçalho `total-number` das listas paginadas. */
  total: number | null;
}

interface LogtoErrorBody {
  code?: string;
  message?: string;
}

const MENSAGENS: Record<string, [number, string]> = {
  'user.username_already_in_use': [409, 'Nome de usuário já em uso'],
  'user.email_already_in_use': [409, 'E-mail já em uso'],
  'user.password_policy_violation': [422, 'Senha fraca: use letras, números e 8+ caracteres'],
};

/** Cliente mínimo da Management API do Logto, autenticado por um app machine-to-machine. */
export class LogtoManagementClient {
  private token: { valor: string; expiraEm: number } | null = null;
  private readonly http: typeof fetch;
  private readonly agora: () => number;

  constructor(private readonly options: LogtoManagementOptions) {
    this.http = options.fetch ?? fetch;
    this.agora = options.agora ?? Date.now;
  }

  async request<T>(
    method: string,
    path: string,
    opts: { query?: Record<string, string | number | undefined>; body?: unknown } = {},
  ): Promise<LogtoResponse<T>> {
    const url = new URL(`${this.options.endpoint}/api${path}`);
    for (const [chave, valor] of Object.entries(opts.query ?? {})) {
      if (valor !== undefined) url.searchParams.set(chave, String(valor));
    }
    const res = await this.enviar(url, method, await this.obterToken(), opts.body);
    if (!res.ok) throw await this.erroDe(res);
    const total = res.headers.get('total-number');
    const texto = res.status === 204 ? '' : await res.text();
    return {
      dados: (texto ? JSON.parse(texto) : undefined) as T,
      total: total === null ? null : Number(total),
    };
  }

  private async enviar(url: URL, method: string, token: string, body?: unknown) {
    try {
      return await this.http(url, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new HttpError(502, 'Logto indisponível');
    }
  }

  private async obterToken(): Promise<string> {
    const { endpoint, appId, appSecret } = this.options;
    if (!appId || !appSecret) {
      throw new HttpError(
        503,
        'Logto não configurado: defina LOGTO_M2M_APP_ID e LOGTO_M2M_APP_SECRET',
      );
    }
    if (this.token && this.token.expiraEm > this.agora()) return this.token.valor;
    let res: Response;
    try {
      res = await this.http(`${endpoint}/oidc/token`, {
        method: 'POST',
        headers: {
          authorization: `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        // indicador fixo da Management API do tenant default (Logto OSS)
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          resource: 'https://default.logto.app/api',
          scope: 'all',
        }),
      });
    } catch {
      throw new HttpError(502, 'Logto indisponível');
    }
    if (!res.ok) throw new HttpError(502, 'Logto recusou as credenciais do app M2M');
    const { access_token: valor, expires_in: expiraEm } = (await res.json()) as {
      access_token: string;
      expires_in: number;
    };
    // renova 30 s antes de vencer
    this.token = { valor, expiraEm: this.agora() + (expiraEm - 30) * 1000 };
    return valor;
  }

  private async erroDe(res: Response): Promise<HttpError> {
    const corpo = (await res.json().catch(() => ({}))) as LogtoErrorBody;
    if (res.status === 404) return new HttpError(404, 'Usuário não encontrado');
    const conhecido = corpo.code ? MENSAGENS[corpo.code] : undefined;
    if (conhecido) return new HttpError(conhecido[0], conhecido[1]);
    if (res.status === 400 || res.status === 422) {
      return new HttpError(422, `Logto recusou os dados: ${corpo.message ?? res.status}`);
    }
    return new HttpError(502, `Falha no Logto (${res.status})`);
  }
}
