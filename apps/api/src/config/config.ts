// Configuração da API: tudo vem do ambiente e é validado com zod na subida (R7).
// Variável nova: adicione aqui, no .env.example e no CLAUDE.md da pasta.
import { z } from 'zod';

/** `VAR=` vazio no .env conta como não informado. */
const opcional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

export const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  /** Postgres da aplicação (infra/docker-compose.yml). */
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'Use postgres://usuario:senha@host/banco'),
  /** URL pública do Logto (vira o issuer dos tokens: {endpoint}/oidc). */
  LOGTO_ENDPOINT: z.url(),
  /** URL do Logto vista de dentro do container (JWKS e Management API). Padrão: LOGTO_ENDPOINT. */
  LOGTO_ENDPOINT_INTERNO: opcional(z.url()),
  /** Indicador do recurso de API no Logto (audience do token). */
  LOGTO_API_RESOURCE: z.string().min(1),
  /** App machine-to-machine para a Management API (POST /auth/sincronizar e /usuarios). */
  LOGTO_M2M_APP_ID: opcional(z.string().min(1)),
  LOGTO_M2M_APP_SECRET: opcional(z.string().min(1)),
  /** Token fixo do agente de WhatsApp e do MCP (Authorization: Bearer). */
  API_SERVICE_TOKEN: z.string().min(32, 'API_SERVICE_TOKEN precisa de pelo menos 32 caracteres'),
  /**
   * Só desenvolvimento: `1` aceita requisição sem token como um admin de desenvolvimento
   * (sessão simulada do web). Ignorado com NODE_ENV=production (ver `authDesativada`).
   */
  AUTH_DISABLED: z
    .preprocess((v) => (v === '' ? undefined : v), z.enum(['0', '1']).optional())
    .transform((v) => v === '1'),
  /** Origens liberadas no CORS, separadas por vírgula. */
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:3000')
    .transform((v) =>
      v
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    ),
  /** Pasta local das evidências quando não há S3 (desenvolvimento). */
  STORAGE_DIR: z.string().min(1).default('./.storage'),
  S3_BUCKET: opcional(z.string().min(1)),
  S3_REGION: opcional(z.string().min(1)),
  S3_ENDPOINT: opcional(z.url()),
  S3_ACCESS_KEY_ID: opcional(z.string().min(1)),
  S3_SECRET_ACCESS_KEY: opcional(z.string().min(1)),
});

export type Config = z.output<typeof configSchema>;

export function carregarConfig(env: Record<string, string | undefined> = process.env): Config {
  const resultado = configSchema.safeParse(env);
  if (!resultado.success) {
    throw new Error(`Configuração inválida da API:\n${z.prettifyError(resultado.error)}`);
  }
  return resultado.data;
}

/** AUTH_DISABLED só vale fora de produção. */
export function authDesativada(config: Config): boolean {
  return config.AUTH_DISABLED && config.NODE_ENV !== 'production';
}

/** Endpoint do Logto para chamadas de servidor (JWKS, Management API). */
export function logtoInterno(config: Config): string {
  return (config.LOGTO_ENDPOINT_INTERNO ?? config.LOGTO_ENDPOINT).replace(/\/+$/, '');
}
