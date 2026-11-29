import { describe, expect, it, vi } from 'vitest';
import { MODELO_API } from './__fixtures__/modelo';
import { ApiError, condutorAtual, criarChecklistApi } from './api';

type Resposta = { status?: number; corpo: unknown };

function api(respostas: Record<string, Resposta>, token: string | undefined = 'tk') {
  const http = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const caminho = String(url).replace('http://api.teste', '');
    const r = respostas[`${init?.method} ${caminho}`];
    if (!r) throw new TypeError('fetch failed');
    return new Response(JSON.stringify(r.corpo), { status: r.status ?? 200 });
  });
  return {
    http,
    api: criarChecklistApi(
      async () => token,
      { API_URL: 'http://api.teste/' },
      http as typeof fetch,
    ),
  };
}

describe('ChecklistCampoApi', () => {
  it('me, veículos do condutor e modelo vigente (snake_case → camelCase)', async () => {
    const { api: a, http } = api({
      'GET /me': { corpo: { condutor_id: 'c1', nome: 'X' } },
      'GET /veiculos?condutor_id=c1': {
        corpo: [{ id: 'v1', placa: 'ABC1D23', modelo: 'Polo', km_atual: 100, outro: 1 }],
      },
      'GET /checklist-modelos/vigente': { corpo: MODELO_API },
    });
    expect(await a.me()).toEqual({ condutorId: 'c1', nome: 'X' });
    expect(await a.veiculosDoCondutor('c1')).toEqual([
      { id: 'v1', placa: 'ABC1D23', modelo: 'Polo', kmAtual: 100 },
    ]);
    const m = await a.modeloVigente();
    expect(m?.fotos.map((f) => f.posicao)).toEqual(['frente', 'traseira', 'painel_hodometro']);
    expect(m?.perguntas[1]).toMatchObject({ problemaQuando: 'nao', categoriaChamado: 'Pneu' });
    expect(http.mock.calls[0]![1]!.headers).toMatchObject({ authorization: 'Bearer tk' });
  });

  it('#86: pré-validação multipart e id da foto exigida no modelo', async () => {
    const { api: a, http } = api({
      'POST /checklists/fotos/pre-validacao': {
        corpo: {
          situacao: 'reprovada',
          motivo: 'Foto escura.',
          dicas: ['Acenda a luz.'],
          validacao_token: 't.s',
        },
      },
      'GET /checklist-modelos/vigente': {
        corpo: { ...MODELO_API, fotos: [{ ...MODELO_API.fotos[0]!, id: 'fe1' }] },
      },
    });
    const form = new FormData();
    expect(await a.preValidarFoto(form)).toEqual({
      situacao: 'reprovada',
      motivo: 'Foto escura.',
      dicas: ['Acenda a luz.'],
      token: 't.s',
    });
    expect(http.mock.calls[0]![1]!.body).toBe(form);
    expect((await a.modeloVigente())!.fotos[0]!.id).toBe('fe1');
  });

  it('404 vira null (veículo, modelo, semana do C2, validação)', async () => {
    const nf = { status: 404, corpo: { message: 'não' } };
    const { api: a } = api({
      'GET /veiculos/v9': nf,
      'GET /checklist-modelos/vigente': nf,
      'GET /checklists/semana?veiculo_id=v9': nf,
      'GET /checklists/c9/validacao': nf,
    });
    expect(await a.veiculo('v9')).toBeNull();
    expect(await a.modeloVigente()).toBeNull();
    expect(await a.semana('v9')).toBeNull();
    expect(await a.validacao('c9')).toBeNull();
  });

  it('POST com Idempotency-Key, PATCH km, foto multipart e último checklist', async () => {
    const { api: a, http } = api({
      'POST /checklists': {
        status: 201,
        corpo: {
          id: 'ck',
          km: 10,
          liberacao: null,
          chamados_abertos: [{ id: 'ch', categoria: 'Pneu', protocolo: null }],
          fotos: [{ id: 'f', posicao: 'frente', sha256: 'x' }],
        },
      },
      'PATCH /checklists/ck/km': { corpo: { id: 'ck', km: 20, fonte: 'ia' } },
      'POST /checklists/ck/fotos': { corpo: { id: 'f2', posicao: 'traseira' } },
      'GET /checklists?veiculo_id=v1&limite=1': {
        corpo: [{ realizado_em: '2026-11-24T12:00:00Z' }],
      },
    });
    const r = await a.criarChecklist({ a: 1 }, 'chave-1');
    expect(r.chamadosAbertos).toEqual([{ id: 'ch', categoria: 'Pneu', protocolo: null }]);
    expect(http.mock.calls[0]![1]!.headers).toMatchObject({ 'idempotency-key': 'chave-1' });
    expect(await a.corrigirKm('ck', 20, 'ia')).toEqual({ id: 'ck', km: 20, fonte: 'ia' });
    const form = new FormData();
    form.set('posicao', 'traseira');
    expect(await a.enviarFoto('ck', form)).toEqual({ id: 'f2', posicao: 'traseira' });
    expect(http.mock.calls[2]![1]!.headers).not.toHaveProperty('content-type');
    expect((await a.ultimoChecklistEm('v1'))?.toISOString()).toBe('2026-11-24T12:00:00.000Z');
  });

  it('erro da API e rede fora viram ApiError', async () => {
    const { api: a } = api(
      { 'GET /me': { status: 403, corpo: { message: ['sem', 'acesso'] } } },
      undefined,
    );
    await expect(a.me()).rejects.toMatchObject({ status: 403, message: 'sem; acesso' });
    await expect(a.veiculo('v1')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('condutorAtual', () => {
  it('do /me; na sessão simulada, SESSAO_SIMULADA_CONDUTOR_ID', async () => {
    expect(await condutorAtual({ me: async () => ({ condutorId: 'c1', nome: null }) })).toBe('c1');
    const vazio = { me: async () => ({ condutorId: null, nome: null }) };
    const env = { SESSAO_SIMULADA: '1', SESSAO_SIMULADA_CONDUTOR_ID: 'c-dev' };
    expect(await condutorAtual(vazio, env)).toBe('c-dev');
    expect(await condutorAtual(vazio, { ...env, NODE_ENV: 'production' })).toBeNull();
  });
});
