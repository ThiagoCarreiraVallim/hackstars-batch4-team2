import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dadosFixture } from '@/lib/painel/__fixtures__/dados';
import { EmpresasCard } from './empresas-card';

describe('EmpresasCard', () => {
  it('colunas do v14 e bloqueios com %', () => {
    const html = renderToStaticMarkup(<EmpresasCard resumo={dadosFixture().empresas!} />);
    expect(html).toContain('Por empresa · base completa do Prime');
    for (const c of [
      'Veículos',
      'Ativos',
      'Próprios',
      'Locados',
      'Condutores',
      'Abastecimentos',
      'Bloqueios',
      'Gasto 12 meses',
      'Média mensal',
    ])
      expect(html).toContain(`>${c}<`);
    expect(html).toContain('1 (1 %)');
    expect(html).toContain('R$ 120 mil');
    expect(html).toContain('R$ 10 mil');
  });
});
