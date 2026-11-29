import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { tanque } from '@/lib/configuracoes/__fixtures__/respostas';
import { TanquesCard } from './tanques-card';

describe('TanquesCard', () => {
  it('busca, colunas e paginação mantendo a aba', () => {
    const html = renderToStaticMarkup(
      <TanquesCard
        lista={{ itens: [tanque()], total: 81, pagina: 2, paginas: 3, busca: 'tst' }}
        acao={vi.fn()}
      />,
    );
    expect(html).toContain('Capacidade do tanque');
    expect(html).toContain('Buscar placa ou modelo');
    expect(html).toContain('Placa · modelo');
    expect(html).toContain('Do modelo (L)');
    expect(html).toContain('Deste veículo (L)');
    expect(html).toContain('Página 2 de 3 · 81 veículos');
    expect(html).toContain('href="/configuracoes?aba=regras&amp;busca=tst"');
    expect(html).toContain('href="/configuracoes?aba=regras&amp;busca=tst&amp;pagina=3"');
  });

  it('vazio com e sem busca', () => {
    const vazio = { itens: [], total: 0, pagina: 1, paginas: 1 };
    expect(renderToStaticMarkup(<TanquesCard lista={vazio} acao={vi.fn()} />)).toContain(
      'Sem veículos no escopo.',
    );
    expect(
      renderToStaticMarkup(<TanquesCard lista={{ ...vazio, busca: 'zzz' }} acao={vi.fn()} />),
    ).toContain('Nenhum veículo encontrado para &quot;zzz&quot;.');
  });
});
