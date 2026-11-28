import { carregarConfig } from '../config/config';

/** Ambiente mínimo válido para testes (valores falsos). */
export const ENV_TESTE = {
  DATABASE_URL: 'postgres://frota:frota@localhost:5432/frota',
  LOGTO_ENDPOINT: 'http://localhost:3001',
  LOGTO_API_RESOURCE: 'https://api.frota.local',
  API_SERVICE_TOKEN: 'token-de-servico-de-teste-com-32-chars',
};

export const configTeste = (extra: Record<string, string> = {}) =>
  carregarConfig({ ...ENV_TESTE, ...extra });
