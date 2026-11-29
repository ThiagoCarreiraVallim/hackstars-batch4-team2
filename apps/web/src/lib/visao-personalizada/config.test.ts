import { describe, expect, it } from 'vitest';
import {
  MSG_LINHA_EXIGE_MES,
  agruparDaConfig,
  configPadrao,
  configVisaoSchema,
  dimensoesSelecionaveis,
  fonteDoIndicador,
  graficoEfetivo,
  normalizarConfig,
  type ConfigVisao,
} from './config';

const AGORA = new Date('2026-03-15T12:00:00Z');
const base = (mudancas: Partial<ConfigVisao> = {}): ConfigVisao => ({
  ...configPadrao(AGORA),
  ...mudancas,
});

describe('configPadrao', () => {
  it('gasto por mês e tipo de gasto nos 12 meses completos, válida no schema', () => {
    const c = configPadrao(AGORA);
    expect(c).toMatchObject({ indicador: 'gasto', linhas: 'mes', colunas: 'categoria' });
    expect(c.periodo).toEqual({ de: '2025-03', ate: '2026-02' });
    expect(configVisaoSchema.parse(c)).toEqual(c);
  });
});

describe('normalizarConfig', () => {
  it('linhas fora do indicador viram a primeira dimensão; colunas iguais ou fora viram null', () => {
    const c = normalizarConfig(
      base({ indicador: 'bloqueios', linhas: 'categoria', colunas: 'mes' }),
    );
    expect(c.linhas).toBe('mes');
    expect(c.colunas).toBeNull();
    expect(normalizarConfig(base({ indicador: 'bloqueios', colunas: 'frota' })).colunas).toBeNull();
    expect(normalizarConfig(base({ linhas: 'filial', colunas: 'filial' })).colunas).toBeNull();
    expect(normalizarConfig(base({ indicador: 'bloqueios', colunas: 'regra' })).colunas).toBe(
      'regra',
    );
  });

  it('remove filtros de dimensão que não existe no indicador e repetidos', () => {
    const c = normalizarConfig(
      base({ indicador: 'bloqueios', filtros: { categoria: ['locacao'], regra: ['a', 'a', 'b'] } }),
    );
    expect(c.filtros).toEqual({ regra: ['a', 'b'] });
  });

  it('litros força combustível e tira "Tipo de gasto" dos seletores', () => {
    const c = normalizarConfig(
      base({ indicador: 'litros', linhas: 'categoria', colunas: 'categoria', filtros: {} }),
    );
    expect(c.filtros.categoria).toEqual(['combustivel']);
    expect(c.linhas).toBe('mes');
    expect(c.colunas).toBeNull();
    expect(dimensoesSelecionaveis('litros')).not.toContain('categoria');
    expect(dimensoesSelecionaveis('gasto')).toContain('categoria');
    expect(
      normalizarConfig(base({ indicador: 'litros', filtros: { categoria: ['locacao'] } })).filtros
        .categoria,
    ).toEqual(['combustivel']);
  });

  it('mantém filtro vazio ("nenhum") e não cria filtro ausente ("todos")', () => {
    const c = normalizarConfig(base({ filtros: { empresa: [] } }));
    expect(c.filtros).toEqual({ empresa: [] });
  });
});

describe('graficoEfetivo', () => {
  it('linha exige mês nas linhas', () => {
    expect(graficoEfetivo(base({ grafico: 'linha' }))).toEqual({ tipo: 'linha' });
    expect(graficoEfetivo(base({ grafico: 'linha', linhas: 'filial' }))).toEqual({
      tipo: 'aviso',
      mensagem: MSG_LINHA_EXIGE_MES,
    });
  });

  it('separados exige mês nas linhas e uma coluna; senão cai para barras', () => {
    expect(graficoEfetivo(base({ grafico: 'separados' }))).toEqual({ tipo: 'separados' });
    expect(graficoEfetivo(base({ grafico: 'separados', colunas: null }))).toEqual({
      tipo: 'barras',
      orientacao: 'vertical',
    });
    expect(graficoEfetivo(base({ grafico: 'separados', linhas: 'filial' }))).toEqual({
      tipo: 'barras',
      orientacao: 'horizontal',
    });
  });

  it('barras: verticais com mês, horizontais sem; tabela e pizza passam direto', () => {
    expect(graficoEfetivo(base())).toEqual({ tipo: 'barras', orientacao: 'vertical' });
    expect(graficoEfetivo(base({ linhas: 'cidade' }))).toEqual({
      tipo: 'barras',
      orientacao: 'horizontal',
    });
    expect(graficoEfetivo(base({ grafico: 'tabela' }))).toEqual({ tipo: 'tabela' });
    expect(graficoEfetivo(base({ grafico: 'pizza', linhas: 'cidade' }))).toEqual({
      tipo: 'pizza',
    });
  });
});

describe('agruparDaConfig', () => {
  it('linhas + colunas + dimensões com filtro, na ordem do contrato', () => {
    expect(
      agruparDaConfig(
        base({ linhas: 'filial', colunas: 'mes', filtros: { combustivel: ['diesel'], frota: [] } }),
      ),
    ).toEqual(['mes', 'filial', 'combustivel', 'frota']);
    expect(agruparDaConfig(base({ colunas: null }))).toEqual(['mes']);
  });

  it('fonte: gasto e litros nos gastos, bloqueios nos bloqueios', () => {
    expect(fonteDoIndicador('gasto')).toBe('gastos');
    expect(fonteDoIndicador('litros')).toBe('gastos');
    expect(fonteDoIndicador('bloqueios')).toBe('bloqueios');
  });
});
