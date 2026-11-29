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

  it('agente dos avisos (C1): padrão local, sem barra final e token vazio = ausente', () => {
    const padrao = carregarConfig(ENV_TESTE);
    expect(padrao.AGENTE_URL).toBe('http://localhost:8000');
    expect(padrao.AGENTE_NOTIFICACAO_TOKEN).toBeUndefined();
    const lido = carregarConfig({
      ...ENV_TESTE,
      AGENTE_URL: 'http://agente:8000/',
      AGENTE_NOTIFICACAO_TOKEN: '',
    });
    expect(lido.AGENTE_URL).toBe('http://agente:8000');
    expect(lido.AGENTE_NOTIFICACAO_TOKEN).toBeUndefined();
  });

  it('chat web do assistente (#105): token vazio = ausente', () => {
    expect(carregarConfig(ENV_TESTE).AGENTE_CHAT_TOKEN).toBeUndefined();
    expect(
      carregarConfig({ ...ENV_TESTE, AGENTE_CHAT_TOKEN: ' \r' }).AGENTE_CHAT_TOKEN,
    ).toBeUndefined();
    expect(carregarConfig({ ...ENV_TESTE, AGENTE_CHAT_TOKEN: 'segredo\r' }).AGENTE_CHAT_TOKEN).toBe(
      'segredo',
    );
  });

  it('checklist semanal: tick desligado por padrão e início da política em Cuiabá', () => {
    const padrao = carregarConfig(ENV_TESTE);
    expect(padrao.CHECKLIST_TICK_INTERVALO_S).toBe(0);
    expect(padrao.CHECKLIST_POLITICA_INICIO).toBeUndefined();
    const lido = carregarConfig({
      ...ENV_TESTE,
      CHECKLIST_TICK_INTERVALO_S: '60',
      CHECKLIST_POLITICA_INICIO: '2026-12-07',
    });
    expect(lido.CHECKLIST_TICK_INTERVALO_S).toBe(60);
    expect(lido.CHECKLIST_POLITICA_INICIO?.toISOString()).toBe('2026-12-07T04:00:00.000Z');
    expect(
      carregarConfig({ ...ENV_TESTE, CHECKLIST_TICK_INTERVALO_S: '' }).CHECKLIST_TICK_INTERVALO_S,
    ).toBe(0);
    expect(() => carregarConfig({ ...ENV_TESTE, CHECKLIST_POLITICA_INICIO: '07/12/2026' })).toThrow(
      /CHECKLIST_POLITICA_INICIO/,
    );
    expect(() => carregarConfig({ ...ENV_TESTE, CHECKLIST_POLITICA_INICIO: '2026-13-45' })).toThrow(
      /CHECKLIST_POLITICA_INICIO/,
    );
    expect(() => carregarConfig({ ...ENV_TESTE, CHECKLIST_TICK_INTERVALO_S: '-1' })).toThrow(
      /CHECKLIST_TICK_INTERVALO_S/,
    );
  });

  it('resumos agendados: sem valor, herda o tick do checklist (opcoesResumos)', () => {
    expect(carregarConfig(ENV_TESTE).RESUMOS_TICK_INTERVALO_S).toBeUndefined();
    expect(
      carregarConfig({ ...ENV_TESTE, RESUMOS_TICK_INTERVALO_S: '' }).RESUMOS_TICK_INTERVALO_S,
    ).toBeUndefined();
    expect(
      carregarConfig({ ...ENV_TESTE, RESUMOS_TICK_INTERVALO_S: '0' }).RESUMOS_TICK_INTERVALO_S,
    ).toBe(0);
    expect(() => carregarConfig({ ...ENV_TESTE, RESUMOS_TICK_INTERVALO_S: '-5' })).toThrow(
      /RESUMOS_TICK_INTERVALO_S/,
    );
  });

  it('validação das fotos por IA: desligada por padrão, us-east-1 e 5 s', () => {
    const padrao = carregarConfig(ENV_TESTE);
    expect(padrao.VALIDACAO_IA_ATIVA).toBe(false);
    expect(padrao.VALIDACAO_IA_INTERVALO_S).toBe(5);
    expect(padrao.REKOGNITION_REGION).toBe('us-east-1');
    expect(padrao.AGENTE_NOTIFICACAO_TOKEN).toBeUndefined();
    const ligado = carregarConfig({
      ...ENV_TESTE,
      VALIDACAO_IA_ATIVA: '1',
      VALIDACAO_IA_INTERVALO_S: '30',
      REKOGNITION_REGION: 'us-west-2',
      AGENTE_NOTIFICACAO_TOKEN: 'x'.repeat(40),
    });
    expect(ligado).toMatchObject({
      VALIDACAO_IA_ATIVA: true,
      VALIDACAO_IA_INTERVALO_S: 30,
      REKOGNITION_REGION: 'us-west-2',
    });
    expect(carregarConfig({ ...ENV_TESTE, VALIDACAO_IA_ATIVA: '' }).VALIDACAO_IA_ATIVA).toBe(false);
    expect(() => carregarConfig({ ...ENV_TESTE, VALIDACAO_IA_ATIVA: 'sim' })).toThrow();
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

  it('storage: local por padrão; s3 exige bucket e credencial completa ou nenhuma', () => {
    const local = carregarConfig(ENV_TESTE);
    expect(local.STORAGE_DRIVER).toBe('local');
    expect(local.LIMITE_CORPO_JSON).toBe('70mb');
    expect(() => carregarConfig({ ...ENV_TESTE, STORAGE_DRIVER: 's3' })).toThrow(/S3_BUCKET/);
    const role = carregarConfig({
      ...ENV_TESTE,
      STORAGE_DRIVER: 's3',
      S3_BUCKET: 'frota-evidencias',
      S3_ACCESS_KEY_ID: '',
      S3_SECRET_ACCESS_KEY: '',
    });
    expect(role.S3_ACCESS_KEY_ID).toBeUndefined();
    expect(() =>
      carregarConfig({ ...ENV_TESTE, S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'AKIA' }),
    ).toThrow(/S3_SECRET_ACCESS_KEY/);
  });

  it('credenciais e tokens sem \\r nem espaços nas pontas (.env salvo no Windows)', () => {
    const config = carregarConfig({
      ...ENV_TESTE,
      API_SERVICE_TOKEN: `${ENV_TESTE.API_SERVICE_TOKEN}\r`,
      LOGTO_API_RESOURCE: 'https://api.frota.local\r',
      LOGTO_M2M_APP_ID: 'm2m-id\r',
      LOGTO_M2M_APP_SECRET: ' m2m-secret \r',
      LOGTO_WEBHOOK_SIGNING_KEY: 'assinatura\r',
      STORAGE_DRIVER: 's3',
      S3_BUCKET: 'frota-evidencias\r',
      S3_REGION: 'sa-east-1\r',
      S3_ACCESS_KEY_ID: 'AKIAEXEMPLO\r',
      S3_SECRET_ACCESS_KEY: 'segredo/aws+exemplo \r\n',
      REKOGNITION_REGION: 'us-east-1\r',
      PRIME_API_URL: 'http://prime',
      PRIME_API_TOKEN: 'prime-token\r',
      PRIME_ANONIMIZACAO_CHAVE: 'k'.repeat(32) + '\r',
      AGENTE_NOTIFICACAO_TOKEN: 'aviso\r',
    });
    expect(config).toMatchObject({
      API_SERVICE_TOKEN: ENV_TESTE.API_SERVICE_TOKEN,
      LOGTO_API_RESOURCE: 'https://api.frota.local',
      LOGTO_M2M_APP_ID: 'm2m-id',
      LOGTO_M2M_APP_SECRET: 'm2m-secret',
      LOGTO_WEBHOOK_SIGNING_KEY: 'assinatura',
      S3_BUCKET: 'frota-evidencias',
      S3_REGION: 'sa-east-1',
      S3_ACCESS_KEY_ID: 'AKIAEXEMPLO',
      S3_SECRET_ACCESS_KEY: 'segredo/aws+exemplo',
      REKOGNITION_REGION: 'us-east-1',
      PRIME_API_TOKEN: 'prime-token',
      PRIME_ANONIMIZACAO_CHAVE: 'k'.repeat(32),
      AGENTE_NOTIFICACAO_TOKEN: 'aviso',
    });
    // só \r ou espaços = não informada (a role da instância vale, sem erro de "too small")
    const vazio = carregarConfig({
      ...ENV_TESTE,
      S3_ACCESS_KEY_ID: '\r',
      S3_SECRET_ACCESS_KEY: ' ',
    });
    expect(vazio.S3_ACCESS_KEY_ID).toBeUndefined();
    expect(vazio.S3_SECRET_ACCESS_KEY).toBeUndefined();
    // o mínimo de 32 caracteres conta depois do trim
    expect(() =>
      carregarConfig({ ...ENV_TESTE, API_SERVICE_TOKEN: `${'x'.repeat(31)}\r` }),
    ).toThrow(/API_SERVICE_TOKEN/);
  });

  it('Prime: URL e token juntos', () => {
    expect(() => carregarConfig({ ...ENV_TESTE, PRIME_API_URL: 'http://prime' })).toThrow(
      /PRIME_API_TOKEN/,
    );
    expect(
      carregarConfig({ ...ENV_TESTE, PRIME_API_URL: 'http://prime', PRIME_API_TOKEN: 't' })
        .PRIME_API_URL,
    ).toBe('http://prime');
  });

  it('chave de pseudonimização é opcional (vazia = não informada)', () => {
    expect(
      carregarConfig({ ...ENV_TESTE, PRIME_ANONIMIZACAO_CHAVE: '' }).PRIME_ANONIMIZACAO_CHAVE,
    ).toBeUndefined();
    expect(
      carregarConfig({ ...ENV_TESTE, PRIME_ANONIMIZACAO_CHAVE: 'k' }).PRIME_ANONIMIZACAO_CHAVE,
    ).toBe('k');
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
