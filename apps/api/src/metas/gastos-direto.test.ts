import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { CATEGORIA_PLANILHA, GastosDiretoDoBanco, montarLinhasDiretas } from './gastos-direto';
import { resolverRecorte } from './recorte';

const comb = {
  mes: '2026-11',
  empresa: 'e1',
  cidade: 'Alfa',
  filial: 'f1',
  departamento: 'd1',
  combustivel: 'diesel',
  vinculo: 'locado',
  valor: 600,
  litros: 100,
  simulado: false,
};
const plan = {
  mes: '2026-11',
  empresa: 'e1',
  cidade: 'Alfa',
  filial: 'f1',
  categoria: 'locacao_manutencao_multa',
  origem: 'financeiro_local',
  valor: 900,
  simulado: false,
};
const frota = [
  { filial: 'f1', departamento: 'd1', veiculos: 2 },
  { filial: 'f1', departamento: 'd2', veiculos: 1 },
];

describe('montarLinhasDiretas (fallback da C3)', () => {
  it('combustível do Prime e manutenção da planilha rateada pelos veículos', () => {
    const { linhas, origem, simulado } = montarLinhasDiretas([comb], [plan], frota);
    expect(linhas[0]).toMatchObject({ categoria: 'combustivel', frota: 'locada', litros: 100 });
    const manut = linhas.filter((l) => l.categoria === 'manutencao');
    expect(manut.map((l) => [l.departamento, l.valor])).toEqual([
      ['d1', 600],
      ['d2', 300],
    ]);
    expect(origem).toEqual({ combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' });
    expect(simulado).toBe(true);
  });

  it('filial sem veículo: sem departamento; filtro de departamento; categoria ignorada', () => {
    const sem = montarLinhasDiretas(
      [],
      [{ ...plan, categoria: 'locacao_automovel', origem: 'locadora' }],
      [],
    );
    expect(sem.linhas).toMatchObject([
      { categoria: 'locacao', departamento: null, frota: 'locada' },
    ]);
    expect(sem.origem.locacao).toBe('planilha');
    const filtrado = montarLinhasDiretas([comb], [plan], frota, ['d2']);
    expect(filtrado.linhas.map((l) => l.departamento)).toEqual(['d2']);
    expect(montarLinhasDiretas([], [{ ...plan, categoria: 'arla' }], frota).linhas).toEqual([]);
    expect(CATEGORIA_PLANILHA.combustivel_diesel).toBeUndefined();
  });

  it('recorte vazio não consulta o banco', async () => {
    const fonte = new GastosDiretoDoBanco({} as never);
    const r = { ...resolverRecorte({}, {}, new Date('2026-11-28T12:00:00Z')), vazio: true };
    expect((await fonte.gastos(r, ['mes'])).linhas).toEqual([]);
  });
});

describeComBanco('GastosDiretoDoBanco (Postgres real)', () => {
  const conexao = conectarTeste();
  afterAll(() => conexao.sql.end());
  it('agrega abastecimentos e orçamento do seed', async () => {
    const fonte = new GastosDiretoDoBanco(conexao.db);
    const r = resolverRecorte(
      { de: new Date('2026-01-01T00:00:00Z'), ate: new Date('2026-11-01T00:00:00Z') },
      {},
      new Date('2026-11-28T12:00:00Z'),
    );
    const resp = await fonte.gastos(r, ['mes', 'categoria']);
    expect(resp.origem.combustivel).toBe('prime');
    expect(resp.linhas.every((l) => typeof l.valor === 'number')).toBe(true);
  });
});
