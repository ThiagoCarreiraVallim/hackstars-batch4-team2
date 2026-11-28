// Porta do Prime usada para liberar o cartão quando o checklist chega. Sem PRIME_API_URL,
// fica null e a liberação acontece só no banco (com evento em eventos_cartao).
import { HttpPrimeClient, type PrimeClient } from '@frota/integrations';
import type { Config } from '../config/config';

export const PRIME = Symbol('PRIME');
export type PrimeOpcional = Pick<PrimeClient, 'liberarAbastecimento'> | null;

export function criarPrime(config: Config): PrimeOpcional {
  if (!config.PRIME_API_URL || !config.PRIME_API_TOKEN) return null;
  return new HttpPrimeClient({ baseUrl: config.PRIME_API_URL, token: config.PRIME_API_TOKEN });
}
