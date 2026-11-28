import { describe, expect, it } from 'vitest';
import { ENV_TESTE } from '../__fixtures__/config';
import { authDesativada, carregarConfig, logtoInterno } from './config';

describe('carregarConfig', () => {
  it('aplica os padrões', () => {
    const config = carregarConfig(ENV_TESTE);
    expect(config.PORT).toBe(4000);
    expect(config.CORS_ORIGIN).toEqual(['http://localhost:3000']);
    expect(config.STORAGE_DIR).toBe('./.storage');
    expect(config.LOGTO_M2M_APP_ID).toBeUndefined();
  });

  it('trata variável vazia como não informada e separa o CORS', () => {
    const config = carregarConfig({
      ...ENV_TESTE,
      LOGTO_M2M_APP_ID: '',
      S3_ENDPOINT: '',
      CORS_ORIGIN: 'http://a.local, http://b.local',
      PORT: '4100',
    });
    expect(config.LOGTO_M2M_APP_ID).toBeUndefined();
    expect(config.S3_ENDPOINT).toBeUndefined();
    expect(config.CORS_ORIGIN).toEqual(['http://a.local', 'http://b.local']);
    expect(config.PORT).toBe(4100);
  });

  it('falha com mensagem legível quando falta variável', () => {
    expect(() => carregarConfig({ ...ENV_TESTE, API_SERVICE_TOKEN: 'curto' })).toThrow(
      /API_SERVICE_TOKEN/,
    );
    expect(() => carregarConfig({ ...ENV_TESTE, DATABASE_URL: 'mysql://x' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('usa o endpoint interno do Logto quando existe', () => {
    expect(logtoInterno(carregarConfig(ENV_TESTE))).toBe('http://localhost:3001');
    expect(
      logtoInterno(carregarConfig({ ...ENV_TESTE, LOGTO_ENDPOINT_INTERNO: 'http://logto:3001/' })),
    ).toBe('http://logto:3001');
  });

  it('AUTH_DISABLED=1 só vale fora de produção', () => {
    expect(authDesativada(carregarConfig(ENV_TESTE))).toBe(false);
    expect(authDesativada(carregarConfig({ ...ENV_TESTE, AUTH_DISABLED: '' }))).toBe(false);
    expect(authDesativada(carregarConfig({ ...ENV_TESTE, AUTH_DISABLED: '1' }))).toBe(true);
    expect(
      authDesativada(carregarConfig({ ...ENV_TESTE, AUTH_DISABLED: '1', NODE_ENV: 'production' })),
    ).toBe(false);
    expect(() => carregarConfig({ ...ENV_TESTE, AUTH_DISABLED: 'sim' })).toThrow(/AUTH_DISABLED/);
  });
});
