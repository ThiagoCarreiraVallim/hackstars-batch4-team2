import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { IndicadoresModule } from './indicadores.module';
import { IndicadoresRepositorio } from './indicadores.repositorio';

describe('IndicadoresController (HTTP)', () => {
  let t: AppModulo;
  const auth = tokenPessoa('sub-1', 'gestao_frota');
  const repo = {
    combustivel: vi
      .fn()
      .mockResolvedValue([
        { mes: '2026-01', categoria: 'combustivel', valor: 100, litros: 20, quantidade: 2 },
      ]),
    custos: vi
      .fn()
      .mockResolvedValue([{ mes: '2026-01', categoria: 'locacao', valor: 300, litros: null }]),
    origemPlanilha: vi.fn().mockResolvedValue({ manutencao: false, locacao: false }),
    bloqueios: vi.fn().mockResolvedValue([
      {
        codigoBloqueio: null,
        mensagemPrime: 'Venda cancelada',
        motivoRecusa: null,
        quantidade: 2,
      },
    ]),
    empresas: vi.fn().mockResolvedValue([]),
    opcoes: vi.fn().mockResolvedValue({
      empresas: [],
      filiais: [
        { id: 'f', nome: 'Filial', unidadePrime: 'AMAZ01', cidade: 'Cuiabá', empresaId: null },
      ],
      departamentos: [],
    }),
  };

  beforeAll(async () => {
    t = await criarAppModulo(IndicadoresModule, [[IndicadoresRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /indicadores/gastos por mês × categoria, com origem, em snake_case', async () => {
    const r = await t
      .http()
      .get('/indicadores/gastos?de=2026-01&ate=2026-03&agrupar=mes,categoria')
      .set('Authorization', auth)
      .expect(200);
    expect(r.body).toEqual({
      linhas: [
        { mes: '2026-01', categoria: 'locacao', valor: 300, litros: null, quantidade: null },
        { mes: '2026-01', categoria: 'combustivel', valor: 100, litros: 20, quantidade: 2 },
      ],
      origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
    });
  });

  it('agrupar=xpto → 400 com os valores aceitos', async () => {
    const r = await t
      .http()
      .get('/indicadores/gastos?de=2026-01&ate=2026-03&agrupar=xpto')
      .set('Authorization', auth)
      .expect(400);
    expect(r.body.erros[0]).toMatchObject({ campo: 'agrupar' });
    expect(r.body.erros[0].mensagem).toMatch(/^agrupar aceita:/);
  });

  it('GET /indicadores/bloqueios?agrupar=regra, /empresas e /opcoes', async () => {
    const b = await t
      .http()
      .get('/indicadores/bloqueios?de=2026-01&ate=2026-01&agrupar=regra')
      .set('Authorization', auth)
      .expect(200);
    expect(b.body.linhas).toEqual([
      { regra: 'venda_cancelada', regra_rotulo: 'Venda cancelada', quantidade: 2 },
    ]);
    const e = await t
      .http()
      .get('/indicadores/empresas?de=2026-01&ate=2026-12')
      .set('Authorization', auth)
      .expect(200);
    expect(e.body).toEqual({ meses: 12, empresas: [] });
    const o = await t.http().get('/indicadores/opcoes').set('Authorization', auth).expect(200);
    expect(o.body.filiais[0]).toMatchObject({ unidade_prime: 'AMAZ01' });
  });

  it('sem painel:ler → 403; sem token → 401', async () => {
    await t.http().get('/indicadores/gastos?de=2026-01&ate=2026-01&agrupar=mes').expect(401);
    await t
      .http()
      .get('/indicadores/gastos?de=2026-01&ate=2026-01&agrupar=mes')
      .set('Authorization', tokenPessoa('sub-2', 'condutor'))
      .expect(403);
    await t
      .http()
      .get('/indicadores/bloqueios?de=2026-01&ate=2026-01&agrupar=mes')
      .set('Authorization', TOKEN_SERVICO)
      .expect(403);
  });
});
