// Configuração da API: tudo vem do ambiente e é validado com zod na subida (R7).
// Variável nova: adicione aqui, no .env.example e no CLAUDE.md da pasta.
import { z } from 'zod';

/** `VAR=` vazio (ou só com espaços e `\r`) no .env conta como não informado. */
const opcional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    schema.optional(),
  );

/**
 * Credencial, token ou nome de recurso: sem espaços nem `\r` nas pontas. Um `.env` salvo no
 * Windows deixa `\r` no fim do valor, e a assinatura da AWS (S3, Rekognition) quebra.
 */
const credencial = () => z.string().trim().min(1);

export const configSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    /** Postgres da aplicação (infra/docker-compose.yml). */
    DATABASE_URL: z
      .string()
      .regex(/^postgres(ql)?:\/\//, 'Use postgres://usuario:senha@host/banco'),
    /** URL pública do Logto (vira o issuer dos tokens: {endpoint}/oidc). */
    LOGTO_ENDPOINT: z.url(),
    /** URL do Logto vista de dentro do container (JWKS e Management API). Padrão: LOGTO_ENDPOINT. */
    LOGTO_ENDPOINT_INTERNO: opcional(z.url()),
    /** Indicador do recurso de API no Logto (audience do token). */
    LOGTO_API_RESOURCE: credencial(),
    /** App machine-to-machine para a Management API (POST /auth/sincronizar e /usuarios). */
    LOGTO_M2M_APP_ID: opcional(credencial()),
    LOGTO_M2M_APP_SECRET: opcional(credencial()),
    /** Chave de assinatura do webhook "FrotAI API" do Logto (pnpm logto:bootstrap). Vazio = 503. */
    LOGTO_WEBHOOK_SIGNING_KEY: opcional(credencial()),
    /**
     * URL pública da API: o Logto chama o webhook POST /auth/eventos-logto nela e, sem S3, os
     * links dos relatórios do agente (GET /arquivos/temporarios, #102) saem dela. Padrão:
     * http://localhost:PORT.
     */
    API_PUBLIC_URL: opcional(z.url()),
    /** Token fixo do agente de WhatsApp e do MCP (Authorization: Bearer). */
    API_SERVICE_TOKEN: z
      .string()
      .trim()
      .min(32, 'API_SERVICE_TOKEN precisa de pelo menos 32 caracteres'),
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
    /** Onde ficam as evidências (fotos, PDFs): `local` (disco, dev) ou `s3`. */
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    /** Pasta local das evidências quando não há S3 (desenvolvimento). */
    STORAGE_DIR: z.string().min(1).default('./.storage'),
    S3_BUCKET: opcional(credencial()),
    S3_REGION: opcional(credencial()),
    /** Só para S3 compatível (MinIO, LocalStack); vazio = AWS. */
    S3_ENDPOINT: opcional(z.url()),
    /** Vazios = credenciais da role da instância (cadeia padrão do SDK da AWS). */
    S3_ACCESS_KEY_ID: opcional(credencial()),
    S3_SECRET_ACCESS_KEY: opcional(credencial()),
    /** Tamanho máximo do corpo JSON (fotos do agente e 5 evidências de 10 MB em base64). */
    LIMITE_CORPO_JSON: z
      .string()
      .regex(/^\d+(kb|mb)$/, 'Use, por exemplo, 25mb')
      .default('70mb'),
    /** API do Prime para liberar o cartão quando o checklist chega. Vazio = só no banco. */
    PRIME_API_URL: opcional(z.url()),
    PRIME_API_TOKEN: opcional(credencial()),
    /**
     * Chave HMAC da pseudonimização (mesma do `importar:prime`, ≥ 32 caracteres). Vazia = a
     * importação da base de pessoas responde 503. Nunca vai para log, resposta ou audit_log.
     */
    PRIME_ANONIMIZACAO_CHAVE: opcional(credencial()),
    /** Agente de WhatsApp (apps/agent): recebe os avisos do checklist semanal (C1). */
    AGENTE_URL: z
      .url()
      .default('http://localhost:8000')
      .transform((v) => v.replace(/\/+$/, '')),
    /**
     * Token do C1 (POST {AGENTE_URL}/notificacoes, header x-notificacao-token), igual ao
     * NOTIFICACAO_TOKEN do agente. Vazio = o aviso só vai para o log.
     */
    AGENTE_NOTIFICACAO_TOKEN: opcional(credencial()),
    /**
     * Chat web do assistente (#105): segredo do POST {AGENTE_URL}/chat (header x-chat-token),
     * igual ao CHAT_TOKEN do agente. Vazio = /assistente/chat responde 503.
     */
    AGENTE_CHAT_TOKEN: opcional(credencial()),
    /** F03: `1` liga o worker que valida as fotos do checklist no AWS Rekognition. */
    VALIDACAO_IA_ATIVA: z
      .preprocess((v) => (v === '' ? undefined : v), z.enum(['0', '1']).default('0'))
      .transform((v) => v === '1'),
    /** Intervalo entre as rodadas do worker de validação, em segundos. */
    VALIDACAO_IA_INTERVALO_S: z.coerce.number().int().min(1).max(3600).default(5),
    /** Região do Rekognition (não existe em todas as regiões; o bucket pode estar em outra). */
    REKOGNITION_REGION: credencial().default('us-east-1'),
    /**
     * Segundos entre execuções do tick do checklist semanal dentro da API. 0 = desligado (o
     * agendamento externo roda `pnpm checklists:tick`).
     */
    CHECKLIST_TICK_INTERVALO_S: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.coerce.number().int().min(0).max(86_400).default(0),
    ),
    /**
     * #104: segundos entre ticks dos resumos agendados por WhatsApp dentro da API. Vazio = o
     * mesmo valor de CHECKLIST_TICK_INTERVALO_S; 0 = desligado (agendamento externo roda
     * `pnpm resumos:tick`).
     */
    RESUMOS_TICK_INTERVALO_S: opcional(z.coerce.number().int().min(0).max(86_400)),
    /**
     * Virada da política do checklist semanal (AAAA-MM-DD, 00:00 em Cuiabá): prazos anteriores
     * não bloqueiam. Vazio = todo prazo vencido sem entrega bloqueia.
     */
    CHECKLIST_POLITICA_INICIO: opcional(
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use AAAA-MM-DD')
        .transform((v) => new Date(`${v}T00:00:00-04:00`))
        .refine((d) => !Number.isNaN(d.getTime()), 'Data inválida'),
    ),
  })
  .superRefine((c, ctx) => {
    if (c.STORAGE_DRIVER === 's3' && !c.S3_BUCKET) {
      ctx.addIssue({
        code: 'custom',
        path: ['S3_BUCKET'],
        message: 'STORAGE_DRIVER=s3 exige S3_BUCKET',
      });
    }
    if (Boolean(c.S3_ACCESS_KEY_ID) !== Boolean(c.S3_SECRET_ACCESS_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['S3_SECRET_ACCESS_KEY'],
        message:
          'Informe S3_ACCESS_KEY_ID e S3_SECRET_ACCESS_KEY juntos (ou nenhum, para usar a role)',
      });
    }
    if (Boolean(c.PRIME_API_URL) !== Boolean(c.PRIME_API_TOKEN)) {
      ctx.addIssue({
        code: 'custom',
        path: ['PRIME_API_TOKEN'],
        message: 'Informe PRIME_API_URL e PRIME_API_TOKEN juntos',
      });
    }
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
