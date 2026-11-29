import { describe, expect, it, vi } from 'vitest';
import {
  INICIO_PATH,
  LOGIN_ERRO_PATH,
  LogtoConfigError,
  ENTRAR_PATH,
  concluirLogin,
  destinoSemSessao,
  getLogtoConfig,
  logtoConfigOuNull,
  rolesFromClaims,
} from './logto';

const env = {
  LOGTO_ENDPOINT: 'http://localhost:3001',
  LOGTO_APP_ID: 'app',
  LOGTO_APP_SECRET: 'secret',
  LOGTO_BASE_URL: 'http://localhost:3000/',
  LOGTO_COOKIE_SECRET: 'x'.repeat(32),
};

describe('logtoConfigOuNull', () => {
  it('null sem Logto configurado, config quando completo', () => {
    expect(logtoConfigOuNull({})).toBeNull();
    expect(logtoConfigOuNull(env)?.appId).toBe('app');
  });
});

describe('getLogtoConfig', () => {
  it('lista todas as variáveis ausentes', () => {
    try {
      getLogtoConfig({});
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(LogtoConfigError);
      expect((error as LogtoConfigError).missing).toEqual([
        'LOGTO_ENDPOINT',
        'LOGTO_APP_ID',
        'LOGTO_APP_SECRET',
        'LOGTO_BASE_URL',
        'LOGTO_COOKIE_SECRET',
      ]);
    }
  });

  it('exige cookie secret com 32+ caracteres', () => {
    expect(() => getLogtoConfig({ ...env, LOGTO_COOKIE_SECRET: 'curto' })).toThrow(
      LogtoConfigError,
    );
  });

  it('monta a config com papéis no ID token e cookie inseguro só em http', () => {
    const config = getLogtoConfig(env);
    expect(config).toMatchObject({
      endpoint: 'http://localhost:3001',
      baseUrl: 'http://localhost:3000',
      cookieSecure: false,
      scopes: ['email', 'roles'],
      resources: [],
    });
    expect(getLogtoConfig({ ...env, LOGTO_BASE_URL: 'https://frota.app' }).cookieSecure).toBe(true);
  });

  it('com recurso de API pede os escopos da Frota', () => {
    const config = getLogtoConfig({ ...env, LOGTO_API_RESOURCE: 'https://api.frota.local' });
    expect(config.resources).toEqual(['https://api.frota.local']);
    expect(config.scopes).toContain('veiculos:ler');
  });
});

describe('rolesFromClaims', () => {
  it('extrai só papéis string', () => {
    expect(rolesFromClaims({ roles: ['diretoria', 3] })).toEqual(['diretoria']);
    expect(rolesFromClaims({})).toEqual([]);
    expect(rolesFromClaims(undefined)).toEqual([]);
  });
});

describe('concluirLogin', () => {
  it('com login concluído vai para a raiz (painel ou campo)', async () => {
    const log = vi.fn();
    await expect(concluirLogin(async () => {}, log)).resolves.toBe(INICIO_PATH);
    expect(log).not.toHaveBeenCalled();
  });

  it('com falha no Logto volta para /conta com aviso e registra o erro', async () => {
    const log = vi.fn();
    const erro = new Error('Sign-in session not found.');
    await expect(
      concluirLogin(async () => {
        throw erro;
      }, log),
    ).resolves.toBe(LOGIN_ERRO_PATH);
    expect(log).toHaveBeenCalledWith('Falha ao concluir login no Logto', erro);
  });
});

describe('destinoSemSessao', () => {
  it('sem sessão manda direto para o login', () => {
    expect(destinoSemSessao(undefined)).toBe(ENTRAR_PATH);
    expect(destinoSemSessao('outro')).toBe(ENTRAR_PATH);
  });

  it('depois de falha no login não redireciona (evita loop)', () => {
    expect(destinoSemSessao('login')).toBeNull();
  });
});
