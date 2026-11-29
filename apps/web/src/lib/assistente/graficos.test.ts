import type { ArtefatoDe } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { BARS, SERIES } from './__fixtures__/chat';
import {
  MAX_CATEGORIAS,
  MAX_PONTOS,
  barrasDeitadas,
  dadosDasBarras,
  dadosDaSerie,
} from './graficos';

describe('dadosDasBarras', () => {
  it('uma série: valores em reais e tabela formatada', () => {
    const d = dadosDasBarras(BARS);
    expect(d.series).toEqual(['s0']);
    expect(d.config.s0).toEqual({ label: 'Gasto por unidade', color: 'var(--chart-1)' });
    expect(d.formato).toBe('moeda');
    expect(d.linhas).toEqual([
      { categoria: 'Sinop', s0: 5000 },
      { categoria: 'Sorriso', s0: 2500.5 },
    ]);
    expect(d.tabela).toEqual({
      colunas: ['Categoria', 'Gasto por unidade'],
      linhas: [
        ['Sinop', 'R$ 5.000,00'],
        ['Sorriso', 'R$ 2.500,50'],
      ],
    });
    expect(d.cortadas).toBe(0);
  });

  it('várias séries agrupam por categoria', () => {
    const a: ArtefatoDe<'bars'> = {
      kind: 'bars',
      title: 'Litros',
      unit: 'litros',
      series: ['Diesel', 'Gasolina'],
      bars: [
        { label: 'Sinop', value: 10, series: 'Diesel' },
        { label: 'Sinop', value: 5, series: 'Gasolina' },
        { label: 'Sorriso', value: 7, series: 'Diesel' },
      ],
    };
    const d = dadosDasBarras(a);
    expect(d.series).toEqual(['s0', 's1']);
    expect(d.linhas).toEqual([
      { categoria: 'Sinop', s0: 10, s1: 5 },
      { categoria: 'Sorriso', s0: 7 },
    ]);
    expect(d.tabela.linhas[1]).toEqual(['Sorriso', '7 L', '—']);
  });

  it('muitas categorias: o gráfico corta, a tabela tem todas', () => {
    const bars = Array.from({ length: MAX_CATEGORIAS + 3 }, (_, i) => ({
      label: `Unidade ${i}`,
      value: i,
    }));
    const d = dadosDasBarras({ ...BARS, unit: 'quantidade', bars });
    expect(d.linhas).toHaveLength(MAX_CATEGORIAS);
    expect(d.cortadas).toBe(3);
    expect(d.tabela.linhas).toHaveLength(MAX_CATEGORIAS + 3);
    expect(barrasDeitadas(d.linhas)).toBe(true);
    expect(barrasDeitadas([{ categoria: 'Sinop' }])).toBe(false);
    expect(barrasDeitadas([{ categoria: 'AM Sinop Matriz Norte' }])).toBe(true);
  });
});

describe('dadosDaSerie', () => {
  it('ordena por mês, rótulo curto no eixo e por extenso na tabela', () => {
    const d = dadosDaSerie(SERIES);
    expect(d.linhas).toEqual([
      { categoria: 'set/26', s0: 2000 },
      { categoria: 'out/26', s0: 3000 },
    ]);
    expect(d.tabela.linhas).toEqual([
      ['set/2026', 'R$ 2.000,00'],
      ['out/2026', 'R$ 3.000,00'],
    ]);
  });

  it('muitos pontos: o gráfico fica com os mais recentes', () => {
    const points = Array.from({ length: MAX_PONTOS + 2 }, (_, i) => ({
      x: `${2000 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
      value: i,
    }));
    const d = dadosDaSerie({ ...SERIES, unit: 'km', points });
    expect(d.linhas).toHaveLength(MAX_PONTOS);
    expect(d.linhas.at(-1)).toMatchObject({ s0: MAX_PONTOS + 1 });
    expect(d.cortadas).toBe(2);
  });
});
