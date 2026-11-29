import { describe, expect, it } from 'vitest';
import { RELATORIO } from '../../__fixtures__/relatorio';
import { gerarPdf, largurasColunas } from './pdf';
import type { Relatorio } from './tabela';

const paginas = (pdf: Buffer) =>
  (pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) ?? []).length;

describe('gerarPdf', () => {
  it('PDF válido de uma página com título e metadados da marca', async () => {
    const pdf = await gerarPdf(RELATORIO, { comprimir: false });
    const texto = pdf.toString('latin1');
    expect(texto.startsWith('%PDF-')).toBe(true);
    expect(texto.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(paginas(pdf)).toBe(1);
    expect(texto).toContain('/Count 1');
    // fonte da marca embutida
    expect(texto).toMatch(/Inter/);
  });

  it('muitas linhas e colunas continuam numa página só', async () => {
    const colunas = Array.from({ length: 12 }, (_, i) => ({
      chave: `c${i}`,
      rotulo: `Coluna ${i}`,
      ...(i > 0 ? { unidade: 'centavos' as const } : {}),
    }));
    const linhas = Array.from({ length: 300 }, (_, n) =>
      Object.fromEntries(colunas.map((c, i) => [c.chave, i === 0 ? `Linha ${n}` : n * 100 + i])),
    );
    const grande: Relatorio = {
      ...RELATORIO,
      kpis: [...RELATORIO.kpis, ...RELATORIO.kpis, ...RELATORIO.kpis],
      tabela: { colunas, linhas, totais: { c0: 'Total', c1: 1 } },
    };
    const pdf = await gerarPdf(grande);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(paginas(pdf)).toBe(1);
  });

  it('tabela vazia, sem KPIs', async () => {
    const pdf = await gerarPdf({
      ...RELATORIO,
      kpis: [],
      tabela: { colunas: RELATORIO.tabela.colunas, linhas: [] },
    });
    expect(paginas(pdf)).toBe(1);
  });
});

describe('largurasColunas', () => {
  it('ocupa a largura toda e respeita o mínimo', () => {
    const colunas = [
      { chave: 'a', rotulo: 'Placa' },
      { chave: 'b', rotulo: 'Descrição muito longa do item' },
    ];
    const w = largurasColunas(colunas, [['ABC1D23', 'x'.repeat(80)]], 700);
    expect(w[0]! + w[1]!).toBeCloseTo(700);
    expect(w[1]!).toBeGreaterThan(w[0]!);
    expect(Math.min(...w)).toBeGreaterThanOrEqual(50);
    expect(largurasColunas([], [], 700)).toEqual([]);
  });
});
