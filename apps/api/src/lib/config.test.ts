import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('usa os padrões locais', () => {
    expect(loadConfig({})).toMatchObject({
      port: 3333,
      apiResource: 'https://api.frota.local',
      logto: { endpoint: 'http://localhost:3001', appId: '', appSecret: '' },
      authDisabled: false,
    });
  });
  it('lê o ambiente e tira a barra final do endpoint', () => {
    const c = loadConfig({
      PORT: '4000',
      LOGTO_ENDPOINT: 'http://logto:3001/',
      LOGTO_M2M_APP_ID: 'id',
      LOGTO_M2M_APP_SECRET: 's',
    });
    expect(c.port).toBe(4000);
    expect(c.logto).toEqual({ endpoint: 'http://logto:3001', appId: 'id', appSecret: 's' });
  });
  it('agente: padrão local e leitura do ambiente', () => {
    expect(loadConfig({}).agente).toEqual({ url: 'http://localhost:8000', lembreteToken: '' });
    expect(
      loadConfig({ AGENTE_URL: 'http://agente:8000/', AGENTE_LEMBRETE_TOKEN: 't' }).agente,
    ).toEqual({ url: 'http://agente:8000', lembreteToken: 't' });
  });

  it('AUTH_DISABLED só vale fora de produção', () => {
    expect(loadConfig({ AUTH_DISABLED: '1' }).authDisabled).toBe(true);
    expect(loadConfig({ AUTH_DISABLED: '1', NODE_ENV: 'production' }).authDisabled).toBe(false);
  });
});
