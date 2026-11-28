type Env = Record<string, string | undefined>;

export interface Config {
  port: number;
  /** Audience esperada nos access tokens do Logto. */
  apiResource: string;
  logto: { endpoint: string; appId: string; appSecret: string };
  /** Só desenvolvimento: dispensa o token. Nunca vale com NODE_ENV=production. */
  authDisabled: boolean;
  /** Agente de WhatsApp (apps/agent): recebe os lembretes do checklist semanal. */
  agente: { url: string; lembreteToken: string };
}

/** Lê o ambiente na hora do uso. As credenciais M2M podem faltar: a API sobe e responde 503. */
export function loadConfig(env: Env = process.env): Config {
  return {
    port: Number(env.PORT ?? 3333),
    apiResource: env.LOGTO_API_RESOURCE || 'https://api.frota.local',
    logto: {
      endpoint: (env.LOGTO_ENDPOINT || 'http://localhost:3001').replace(/\/+$/, ''),
      appId: env.LOGTO_M2M_APP_ID ?? '',
      appSecret: env.LOGTO_M2M_APP_SECRET ?? '',
    },
    authDisabled: env.AUTH_DISABLED === '1' && env.NODE_ENV !== 'production',
    agente: {
      url: (env.AGENTE_URL || 'http://localhost:8000').replace(/\/+$/, ''),
      lembreteToken: env.AGENTE_LEMBRETE_TOKEN ?? '',
    },
  };
}
