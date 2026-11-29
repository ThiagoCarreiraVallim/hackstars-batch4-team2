// Porta do Prime usada para bloquear e liberar o cartão pelo checklist semanal. Sem
// PRIME_API_URL, fica null e a mudança acontece só no banco (Prime mock), com evento em
// eventos_cartao e `resposta_prime = {"prime":"nao_configurado"}`.
import { HttpPrimeClient, type PrimeClient } from '@frota/integrations';
import type { Config } from '../config/config';

export const PRIME = Symbol('PRIME');
export type PrimeOpcional = Pick<
  PrimeClient,
  'liberarAbastecimento' | 'bloquearAbastecimento'
> | null;

export function criarPrime(config: Config): PrimeOpcional {
  if (!config.PRIME_API_URL || !config.PRIME_API_TOKEN) return null;
  return new HttpPrimeClient({ baseUrl: config.PRIME_API_URL, token: config.PRIME_API_TOKEN });
}
