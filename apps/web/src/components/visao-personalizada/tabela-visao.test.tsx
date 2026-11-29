import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  configTeste,
  dadosManuais,
  dadosTeste,
} from '@/lib/visao-personalizada/__fixtures__/dados';
import { montarPivo } from '@/lib/visao-personalizada/pivo';
import { TabelaVisao } from './tabela-visao';

describe('TabelaVisao', () => {
  it('linhas × colunas com Total em negrito e números tabulares', () => {
    const d = dadosManuais(
      [
        { mes: '2025-01', categoria: 'combustivel', v: 1000 },
        { mes: '2025-01', categoria: 'locacao', v: 500 },
      ],
      { categoria: { combustivel: 'Combustível', locacao: 'Locação' } },
    );
    const c = configTeste({ linhas: 'mes', colunas: 'categoria' });
    const html = renderToStaticMarkup(<TabelaVisao pivo={montarPivo(d, c)} config={c} dados={d} />);
    expect(html).toContain('Mês \\ Tipo de gasto');
    expect(html).toContain('>Combustível<');
    expect(html).toContain('>jan/25<');
    expect(html).toContain('R$ 1.500,00');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('font-bold');
    expect(html.match(/>Total</g)).toHaveLength(2);
  });

  it('aviso de recorte', () => {
    const c = configTeste({ indicador: 'bloqueios', linhas: 'veiculo', colunas: 'mes' });
    const d = dadosTeste(c);
    const html = renderToStaticMarkup(<TabelaVisao pivo={montarPivo(d, c)} config={c} dados={d} />);
    expect(html).toContain('SIM1A');
    expect(html).not.toContain('Mostrando');
  });
});
