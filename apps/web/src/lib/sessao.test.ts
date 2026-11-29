import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cookieGet = vi.fn();
const getLogtoContext = vi.fn();
vi.mock('next/headers', () => ({ cookies: async () => ({ get: cookieGet }) }));
vi.mock('@logto/next/server-actions', () => ({ getLogtoContext }));

const { obterSessao, podeGerirWhatsapp, sessaoDeClaims, sessaoSimulada, sessaoSimuladaAtiva } =
  await import('./sessao');

const LOGTO = {
  LOGTO_ENDPOINT: 'http://localhost:3001',
  LOGTO_APP_ID: 'app',
  LOGTO_APP_SECRET: 'segredo',
  LOGTO_BASE_URL: 'http://localhost:3000',
  LOGTO_COOKIE_SECRET: 'x'.repeat(32),
};

describe('sessaoSimuladaAtiva', () => {
  it('nunca em produção', () => {
    expect(sessaoSimuladaAtiva({ NODE_ENV: 'production', SESSAO_SIMULADA: '1' })).toBe(false);
  });
  it('em dev sem Logto configurado, liga sozinha', () => {
    expect(sessaoSimuladaAtiva({ NODE_ENV: 'development' })).toBe(true);
  });
  it('em dev com Logto, só com SESSAO_SIMULADA=1', () => {
    expect(sessaoSimuladaAtiva({ NODE_ENV: 'development', ...LOGTO })).toBe(false);
    expect(sessaoSimuladaAtiva({ NODE_ENV: 'development', SESSAO_SIMULADA: '1', ...LOGTO })).toBe(
      true,
    );
  });
  it('SESSAO_SIMULADA=0 desliga', () => {
    expect(sessaoSimuladaAtiva({ NODE_ENV: 'development', SESSAO_SIMULADA: '0' })).toBe(false);
  });
});

describe('sessaoSimulada', () => {
  it('usa o papel do cookie, depois o do env, depois gestao_frota', () => {
    expect(sessaoSimulada('diretoria', {}).papeis).toEqual(['diretoria']);
    // papel legado do #127 no cookie cai no padrão
    expect(sessaoSimulada('admin_ti', {}).papeis).toEqual(['gestao_frota']);
    expect(sessaoSimulada(undefined, { SESSAO_SIMULADA_PAPEL: 'condutor' }).nome).toBe(
      'João Pereira',
    );
    const padrao = sessaoSimulada(undefined, {});
    expect(padrao.papeis).toEqual(['gestao_frota']);
    expect(padrao.simulada).toBe(true);
    expect(padrao.papelRotulo).toContain('sessão simulada');
  });
  it('papel inválido cai no padrão', () => {
    expect(sessaoSimulada('hacker', {}).papeis).toEqual(['gestao_frota']);
  });
});

describe('sessaoDeClaims', () => {
  it('mapeia nome e papéis conhecidos do Logto', () => {
    const s = sessaoDeClaims({ name: 'Ana', roles: ['gestao_frota', 'outro'] });
    expect(s.nome).toBe('Ana');
    expect(s.papeis).toEqual(['gestao_frota']);
    expect(s.simulada).toBe(false);
    expect(s.usuario).toBeUndefined();
  });
  it('guarda o username do Logto (ex.: conta de teste)', () => {
    const s = sessaoDeClaims({ name: 'Demo Diretoria', username: 'demo_diretoria' });
    expect(s.usuario).toBe('demo_diretoria');
    expect(s.nome).toBe('Demo Diretoria');
  });
  it('sem nome nem papel', () => {
    const s = sessaoDeClaims(null);
    expect(s.nome).toBe('Usuário');
    expect(s.papelRotulo).toBe('sem perfil');
  });
});

describe('podeGerirWhatsapp', () => {
  it('só o gestor de frota (integrações, #127)', () => {
    expect(podeGerirWhatsapp({ papeis: ['gestao_frota'] })).toBe(true);
    expect(podeGerirWhatsapp({ papeis: ['gestor_filial'] })).toBe(false);
    expect(podeGerirWhatsapp({ papeis: ['condutor', 'diretoria'] })).toBe(false);
    expect(podeGerirWhatsapp(null)).toBe(false);
  });
});

describe('obterSessao', () => {
  const original = { ...process.env };
  beforeEach(() => {
    for (const k of Object.keys(LOGTO)) delete process.env[k];
    delete process.env.SESSAO_SIMULADA;
  });
  afterEach(() => {
    process.env = { ...original };
    vi.clearAllMocks();
  });

  it('em teste (não produção) sem Logto: sessão simulada com o papel do cookie', async () => {
    cookieGet.mockReturnValue({ value: 'diretoria' });
    const s = await obterSessao();
    expect(s?.papeis).toEqual(['diretoria']);
    expect(getLogtoContext).not.toHaveBeenCalled();
  });

  it('com Logto e sem simulação: usa o contexto do Logto', async () => {
    Object.assign(process.env, LOGTO, { SESSAO_SIMULADA: '0' });
    getLogtoContext.mockResolvedValue({
      isAuthenticated: true,
      claims: { name: 'Ana', roles: ['diretoria'] },
    });
    expect((await obterSessao())?.papeis).toEqual(['diretoria']);
    getLogtoContext.mockResolvedValue({ isAuthenticated: false });
    expect(await obterSessao()).toBeNull();
  });

  it('sem Logto e com simulação desligada: sem sessão', async () => {
    process.env.SESSAO_SIMULADA = '0';
    expect(await obterSessao()).toBeNull();
  });
});
