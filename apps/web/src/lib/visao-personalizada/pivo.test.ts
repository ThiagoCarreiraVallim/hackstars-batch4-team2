import { describe, expect, it } from 'vitest';
import { configTeste, dadosManuais, dadosTeste } from './__fixtures__/dados';
import {
  SEM_VALOR,
  medidaDe,
  montarPivo,
  passaFiltros,
  recortarTabela,
  rotuloDe,
  valoresDaDimensao,
} from './pivo';

const dados = dadosManuais(
  [
    { mes: '2025-02', categoria: 'combustivel', cidade: 'Cuiabá', v: 100 },
    { mes: '2025-01', categoria: 'combustivel', cidade: 'Sinop', v: 50 },
    { mes: '2025-01', categoria: 'manutencao', cidade: 'Cuiabá', v: 30 },
    { mes: '2025-02', categoria: 'locacao', v: 20 },
  ],
  { categoria: { combustivel: 'Combustível', manutencao: 'Manutenção', locacao: 'Locação' } },
);

describe('montarPivo', () => {
  it('agrega linhas × colunas com totais; mês em ordem cronológica, colunas por total', () => {
    const p = montarPivo(dados, configTeste({ linhas: 'mes', colunas: 'categoria' }));
    expect(p.linhas).toEqual(['2025-01', '2025-02']);
    expect(p.colunas).toEqual(['combustivel', 'manutencao', 'locacao']);
    expect(p.valor('2025-01', 'combustivel')).toBe(50);
    expect(p.valor('2025-02', 'manutencao')).toBe(0);
    expect(p.totalLinha('2025-02')).toBe(120);
    expect(p.totalColuna('combustivel')).toBe(150);
    expect(p.total).toBe(200);
  });

  it('sem colunas: valor = total da linha; valor ausente vira "Sem …" no fim', () => {
    const c = configTeste({ linhas: 'cidade', colunas: null });
    const p = montarPivo(dados, c);
    expect(p.colunas).toEqual([]);
    expect(p.linhas).toEqual(['Cuiabá', 'Sinop', SEM_VALOR]);
    expect(p.valor('Cuiabá')).toBe(130);
    expect(rotuloDe(dados, 'cidade', SEM_VALOR)).toBe('Sem cidade');
    expect(rotuloDe(dados, 'mes', '2025-01')).toBe('jan/25');
    expect(rotuloDe(dados, 'categoria', 'locacao')).toBe('Locação');
    expect(rotuloDe(dados, 'filial', 'x')).toBe('x');
  });

  it('filtros: ausente = todos, [] = nenhum, lista = só os marcados', () => {
    const base = { linhas: 'mes' as const, colunas: null };
    expect(montarPivo(dados, configTeste({ ...base, filtros: {} })).total).toBe(200);
    expect(montarPivo(dados, configTeste({ ...base, filtros: { categoria: [] } })).total).toBe(0);
    expect(
      montarPivo(dados, configTeste({ ...base, filtros: { categoria: ['manutencao', 'locacao'] } }))
        .total,
    ).toBe(50);
    expect(
      montarPivo(dados, configTeste({ ...base, filtros: { cidade: [SEM_VALOR] } })).total,
    ).toBe(20);
  });

  it('medida conforme o indicador: valor, litros ou quantidade', () => {
    const r = dados.registros[0]!;
    expect(medidaDe('gasto', r)).toBe(100);
    expect(medidaDe('litros', r)).toBe(10);
    expect(medidaDe('bloqueios', r)).toBe(100);
    const litros = montarPivo(dados, configTeste({ indicador: 'litros', colunas: null }));
    expect(litros.total).toBe(15); // só combustível
  });

  it('passaFiltros ignora a dimensão `exceto`', () => {
    const r = dados.registros[2]!;
    expect(passaFiltros(r, { categoria: ['combustivel'] })).toBe(false);
    expect(passaFiltros(r, { categoria: ['combustivel'] }, 'categoria')).toBe(true);
  });
});

describe('valoresDaDimensao', () => {
  it('aplica os outros filtros e mantém os valores desmarcados da própria dimensão', () => {
    const c = configTeste({ filtros: { categoria: ['combustivel'], cidade: ['Cuiabá'] } });
    expect(valoresDaDimensao(dados, c, 'categoria').map((v) => v.chave)).toEqual([
      'combustivel',
      'manutencao',
    ]);
    expect(valoresDaDimensao(dados, c, 'cidade')).toEqual([
      { chave: 'Cuiabá', rotulo: 'Cuiabá' },
      { chave: 'Sinop', rotulo: 'Sinop' },
    ]);
    const meses = valoresDaDimensao(dados, configTeste(), 'mes');
    expect(meses.map((m) => m.rotulo)).toEqual(['jan/25', 'fev/25']);
    expect(valoresDaDimensao(dados, configTeste(), 'cidade').at(-1)?.chave).toBe(SEM_VALOR);
  });
});

describe('recortarTabela', () => {
  it('até 12 meses (os mais recentes) e 12 colunas, com aviso', () => {
    const c = configTeste({
      linhas: 'mes',
      colunas: 'filial',
      periodo: { de: '2024-01', ate: '2025-12' },
    });
    const d = dadosTeste({ ...c, colunas: 'veiculo', indicador: 'bloqueios' });
    const p = montarPivo(d, { ...c, indicador: 'bloqueios', colunas: 'veiculo' });
    const r = recortarTabela(p, { ...c, indicador: 'bloqueios', colunas: 'veiculo' });
    expect(p.linhas).toHaveLength(24);
    expect(r.linhas).toEqual(p.linhas.slice(-12));
    expect(r.colunas).toHaveLength(10);
    expect(r.avisos).toEqual(['Mostrando 12 de 24 linhas.']);
  });

  it('até 20 linhas fora do mês e 12 colunas', () => {
    const linhas = Array.from({ length: 25 }, (_, i) => ({
      cidade: `C${i}`,
      mes: `2025-${String((i % 12) + 1).padStart(2, '0')}`,
      filial: `F${i % 14}`,
      v: 100 - i,
    }));
    const d = dadosManuais(linhas);
    const c = configTeste({ linhas: 'cidade', colunas: 'filial' });
    const r = recortarTabela(montarPivo(d, c), c);
    expect(r.linhas).toHaveLength(20);
    expect(r.linhas[0]).toBe('C0');
    expect(r.avisos).toEqual(['Mostrando 12 de 14 colunas.', 'Mostrando 20 de 25 linhas.']);
  });
});
