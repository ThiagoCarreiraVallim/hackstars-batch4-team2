import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RESPOSTA_ECONOMIA } from '@/lib/economia/__fixtures__/economia';
import { economiaSchema } from '@/lib/economia/api';
import { EconomiaPreco } from './economia-preco';

const AGORA = new Date('2031-06-15T12:00:00Z');
const render = (mais: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    <EconomiaPreco dados={economiaSchema.parse({ ...RESPOSTA_ECONOMIA, ...mais })} agora={AGORA} />,
  );

describe('EconomiaPreco', () => {
  it('mostra KPIs, gráfico e tabela sem NaN nem undefined', () => {
    const html = render();
    for (const texto of [
      'Gasto no período',
      'R$ 12.500,50',
      'Economia possível · conservadora',
      '3,3 % do gasto',
      'Economia possível · máxima',
      'R$ 980,75',
      'Cobertura',
      '75,0 %',
      '30 de 40 abastecimentos',
      'Economia possível mês a mês',
      'Por empresa e mês (o Prime não separa a economia por unidade).',
      'Preço pago x posto mais barato da rede hoje · por cidade',
      'mai/2031 (último mês fechado)',
      'Litros no mês',
      'Diesel S10',
      'R$ 6,399/L',
      'Posto Teste A',
      'Sem preço da rede',
    ])
      expect(html).toContain(texto);
    expect(html).not.toMatch(/NaN|undefined/);
    expect(html).not.toContain('poucas cidades');
  });

  it('cobertura baixa mostra o aviso da coleta de preços', () => {
    const html = render({ cobertura: { abastecimentos_com_referencia: 1, total: 10 } });
    expect(html).toContain('A coleta de preços da rede ainda cobre poucas cidades (ver #52).');
  });

  it('sem abastecimentos: estado vazio, sem gráfico nem tabela', () => {
    const html = render({
      kpis: {
        gasto: 0,
        economia_conservadora: 0,
        economia_maxima: 0,
        percentual_conservadora: 0,
        percentual_maxima: 0,
      },
      por_mes: [],
      por_cidade: [],
      cobertura: { abastecimentos_com_referencia: 0, total: 0 },
    });
    expect(html).toContain('Sem abastecimentos no período');
    expect(html).not.toContain('Litros no mês');
    expect(html).not.toMatch(/NaN|undefined/);
  });

  it('mês da tabela sem abastecimentos', () => {
    const html = render({ por_cidade: [] });
    expect(html).toContain('Sem abastecimentos em mai/2031.');
  });
});
