import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { obterNotaFrota } from '@/lib/dados';
import { NotaFrotaCard, RankingNotaFrota } from './nota-frota';

const nota = await obterNotaFrota();
const primeira = nota.ranking[0]!;

describe('Nota da Frota', () => {
  it('cartão mostra a nota da filial, a posição e os 4 componentes com peso', () => {
    const html = renderToStaticMarkup(<NotaFrotaCard nota={nota} filial={primeira} />);
    expect(html).toContain(`Nota da Frota · ${primeira.filial}`);
    expect(html).toContain(`1º de ${nota.ranking.length}`);
    for (const r of [
      'Checklists em dia',
      'Chamados no prazo',
      'Cadastros completos',
      'Chamados com responsável',
    ])
      expect(html).toContain(r);
    expect(html).toContain('peso 30%');
  });

  it('ranking lista todas as filiais e marca a escolhida', () => {
    const html = renderToStaticMarkup(
      <RankingNotaFrota
        nota={nota}
        selecionada={primeira.filial}
        href={(f) => `/painel?filial=${f}`}
      />,
    );
    expect(html.match(/<li/g)).toHaveLength(nota.ranking.length);
    expect(html).toContain('aria-current="page"');
    expect(html).toContain(`/painel?filial=${primeira.filial}`);
  });
});
