import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ColunasEsperadas, hrefModelo } from './colunas-esperadas';

describe('ColunasEsperadas', () => {
  it('tabela das quatro planilhas com "Baixar modelo" para cada uma', () => {
    const html = renderToStaticMarkup(<ColunasEsperadas />);
    expect(html).toContain('Colunas esperadas');
    expect(html).toContain('PLACA, FILIAL');
    expect(html).toContain('NOME, UNIDADE');
    expect(html).toContain('unidade;cidade;uf');
    expect(html.match(/Baixar modelo/g)).toHaveLength(4);
    for (const f of [
      'planilha_frota',
      'planilha_orcamento',
      'planilha_pessoas',
      'planilha_unidades',
    ])
      expect(html).toContain(`href="${hrefModelo(f)}"`);
    expect(hrefModelo('planilha_frota')).toBe('/importacao/modelo/planilha_frota');
  });
});
