import { describe, expect, it, vi } from 'vitest';
import { DEP_SERVICOS, EMPRESA_A, FILIAL_ALFA, FILIAL_BETA } from '../__fixtures__/gastos-c3';
import { SERVICO } from '../auth/usuario-atual';
import type { IndicadoresService } from '../indicadores/indicadores.service';
import { GastosDoIndicadores, paraLinhaGastos } from './gastos-c3.adapter';
import { resolverRecorte } from './recorte';

const AGORA = new Date('2026-11-28T12:00:00Z');
const NOV = new Date('2026-11-01T00:00:00Z');

/** Linhas como a C3 devolve: nomes e ids lado a lado. */
const linhasC3 = [
  {
    mes: '2026-11',
    filial: 'Alfa',
    filialId: FILIAL_ALFA,
    categoria: 'combustivel',
    valor: 600,
    litros: 100,
  },
  {
    mes: '2026-11',
    filial: 'Alfa',
    filialId: FILIAL_ALFA,
    categoria: 'manutencao',
    valor: 300,
    litros: null,
  },
  {
    mes: '2026-11',
    filial: 'Beta',
    filialId: FILIAL_BETA,
    categoria: 'combustivel',
    valor: 50,
    litros: 10,
  },
];

function criar(origem = { combustivel: 'prime', manutencao: 'planilha', locacao: 'planilha' }) {
  const gastos = vi.fn().mockResolvedValue({ linhas: linhasC3, origem });
  return {
    gastos,
    fonte: new GastosDoIndicadores({ gastos } as unknown as IndicadoresService),
  };
}

describe('GastosDoIndicadores (adaptador da C3 em processo)', () => {
  it('traduz o recorte para os filtros da C3 e as linhas para ids', async () => {
    const { fonte, gastos } = criar();
    const r = resolverRecorte(
      { de: NOV, ate: NOV, empresa: [EMPRESA_A], filialId: FILIAL_ALFA },
      {},
      AGORA,
    );
    const resp = await fonte.gastos(r, ['mes', 'filial', 'categoria']);
    expect(gastos).toHaveBeenCalledWith(
      {
        de: '2026-11',
        ate: '2026-11',
        empresa: EMPRESA_A,
        cidade: undefined,
        filialId: FILIAL_ALFA,
        departamento: undefined,
        agrupar: 'mes,filial,categoria',
      },
      SERVICO,
    );
    expect(resp.linhas[0]).toEqual({
      mes: '2026-11',
      filial: FILIAL_ALFA,
      categoria: 'combustivel',
      valor: 600,
      litros: 100,
    });
    expect(resp.simulado).toBe(false);
  });

  it('várias filiais do escopo (C4): agrupa por filial na C3 e filtra aqui', async () => {
    const { fonte, gastos } = criar({
      combustivel: 'prime',
      manutencao: 'simulado',
      locacao: 'planilha',
    });
    const r = resolverRecorte(
      { de: NOV, ate: NOV },
      { filialIds: [FILIAL_ALFA, 'f-outra'] },
      AGORA,
    );
    const resp = await fonte.gastos(r, ['categoria']);
    expect(gastos.mock.calls[0]![0]).toMatchObject({
      filialId: undefined,
      agrupar: 'categoria,filial',
    });
    expect(resp.linhas).toEqual([
      { categoria: 'combustivel', valor: 600, litros: 100 },
      { categoria: 'manutencao', valor: 300, litros: null },
    ]);
    expect(resp.simulado).toBe(true);
  });

  it('recorte vazio não chama a C3; departamento único vai como filtro', async () => {
    const { fonte, gastos } = criar();
    const r = resolverRecorte({}, { filialIds: [] }, AGORA);
    expect((await fonte.gastos(r, ['mes'])).linhas).toEqual([]);
    expect(gastos).not.toHaveBeenCalled();
    await fonte.gastos(resolverRecorte({ departamento: DEP_SERVICOS }, {}, AGORA), []);
    expect(gastos.mock.calls[0]![0]).toMatchObject({
      departamento: DEP_SERVICOS,
      agrupar: 'categoria',
    });
  });

  it('mapeia todas as dimensões', () => {
    const l = paraLinhaGastos(
      {
        mes: '2026-11',
        empresa: 'Empresa A',
        empresaId: EMPRESA_A,
        cidade: 'Alfa',
        filialId: FILIAL_ALFA,
        departamento: 'Serviços',
        departamentoId: null,
        categoria: 'locacao',
        combustivel: null,
        frota: 'locada',
        valor: 10,
        litros: null,
      },
      ['mes', 'empresa', 'cidade', 'filial', 'departamento', 'categoria', 'combustivel', 'frota'],
    );
    expect(l).toEqual({
      mes: '2026-11',
      empresa: EMPRESA_A,
      cidade: 'Alfa',
      filial: FILIAL_ALFA,
      departamento: null,
      categoria: 'locacao',
      combustivel: null,
      frota: 'locada',
      valor: 10,
      litros: null,
    });
  });
});
