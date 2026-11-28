// Conexão do número do agente de WhatsApp (Evolution API v2). Só roda no servidor: a apikey
// nunca vai para o navegador. Modo por env: EVOLUTION_MODO=mock (padrão) | evolution.
import { AdaptadorEvolution } from './evolution';
import { AdaptadorMock } from './mock';

export type EstadoConexao = 'desconectado' | 'aguardando_leitura' | 'conectado';

export interface QrCode {
  /** data URL (data:image/png;base64,… ou svg) pronta para <img src>. */
  imagem: string;
  /** ISO 8601. Depois disso o QR não vale mais e precisa ser gerado de novo. */
  expiraEm: string;
}

export interface StatusWhatsapp {
  modo: 'mock' | 'evolution';
  instancia: string;
  estado: EstadoConexao;
  numero: string | null;
  nome: string | null;
}

export interface AdaptadorWhatsapp {
  status(): Promise<StatusWhatsapp>;
  gerarQr(): Promise<QrCode>;
  desconectar(): Promise<void>;
}

export class ConfigWhatsappError extends Error {
  constructor(readonly faltando: string[]) {
    super(`Evolution API não configurada. Defina em apps/web/.env.local: ${faltando.join(', ')}`);
    this.name = 'ConfigWhatsappError';
  }
}

/** Tempo de vida do QR do WhatsApp (o aparelho troca o código a cada ~40 s). */
export const QR_VALIDADE_MS = 40_000;

type Env = Record<string, string | undefined>;

export function escolherAdaptador(
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): AdaptadorWhatsapp {
  const modo = env.EVOLUTION_MODO ?? 'mock';
  if (modo === 'evolution') {
    const faltando = ['EVOLUTION_API_URL', 'EVOLUTION_API_KEY', 'EVOLUTION_INSTANCE'].filter(
      (k) => !env[k],
    );
    if (faltando.length) throw new ConfigWhatsappError(faltando);
    return new AdaptadorEvolution({
      url: env.EVOLUTION_API_URL!,
      apiKey: env.EVOLUTION_API_KEY!,
      instancia: env.EVOLUTION_INSTANCE!,
      fetch: fetcher,
    });
  }
  if (modo !== 'mock')
    throw new ConfigWhatsappError([`EVOLUTION_MODO (mock|evolution, veio "${modo}")`]);
  return AdaptadorMock.compartilhado(env.EVOLUTION_INSTANCE ?? 'frota-agente');
}
