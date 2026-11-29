import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acoes-chamados', () => ({
  tratarChamado: vi.fn(),
  resolverChamado: vi.fn(),
  trocarResponsavel: vi.fn(),
  reabrirChamado: vi.fn(),
}));

import { chamado } from '@/lib/chamados-api/__fixtures__/chamado';
import { KanbanChamados } from './kanban-chamados';

const AGORA = new Date('2026-11-27T12:00:00.000Z');
const vazio = { novo: [], em_tratamento: [], resolvido: [] };

describe('KanbanChamados', () => {
  it('três colunas com título e contador', () => {
    const html = renderToStaticMarkup(
      <KanbanChamados
        agora={AGORA}
        podeReabrir
        dados={{
          colunas: {
            novo: [chamado({ id: 'n1' }), chamado({ id: 'n2', protocolo: 'OS-20261126-0008' })],
            em_tratamento: [],
            resolvido: [
              chamado({
                id: 'r1',
                etapa: 'resolvido',
                status: 'resolvido',
                protocolo: 'OS-20261120-0001',
              }),
            ],
          },
          maisResolvidos: false,
        }}
      />,
    );
    for (const t of ['Novos', 'Em tratamento', 'Resolvidos']) expect(html).toContain(`>${t}</h2>`);
    expect(html).toMatch(/Novos<\/h2><\/div><span[^>]*>2<\/span>/);
    expect(html).toContain('OS-20261126-0008');
    expect(html).toContain('>Reabrir</button>');
    expect(html).toContain('Nenhum chamado em tratamento.');
    expect(html).not.toContain('Ver mais');
  });
  it('estado vazio de cada coluna', () => {
    const html = renderToStaticMarkup(
      <KanbanChamados
        agora={AGORA}
        podeReabrir={false}
        dados={{ colunas: vazio, maisResolvidos: false }}
      />,
    );
    expect(html).toContain('Nenhum chamado novo.');
    expect(html).toContain('Nenhum chamado em tratamento.');
    expect(html).toContain('Nenhum chamado resolvido nos últimos 30 dias.');
  });
  it('"Ver mais" nos resolvidos quando há mais que o limite', () => {
    const html = renderToStaticMarkup(
      <KanbanChamados
        agora={AGORA}
        podeReabrir={false}
        dados={{ colunas: vazio, maisResolvidos: true }}
        hrefMaisResolvidos="/chamados?mais=1"
      />,
    );
    expect(html).toContain('href="/chamados?mais=1"');
    expect(html).toContain('Ver mais');
  });
});
