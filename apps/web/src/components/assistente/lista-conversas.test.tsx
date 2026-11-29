import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ListaConversas } from './lista-conversas';

const conversas = [
  {
    id: '1',
    titulo: 'Gasto de diesel',
    criadoEm: '2026-11-01T10:00:00.000Z',
    atualizadoEm: '2026-11-01T10:00:00.000Z',
  },
  {
    id: '2',
    titulo: 'Bloqueios em Sinop',
    criadoEm: '2026-11-01T08:00:00.000Z',
    atualizadoEm: '2026-11-01T08:00:00.000Z',
  },
];

const noop = () => {};
const render = (props: Partial<Parameters<typeof ListaConversas>[0]> = {}) =>
  renderToStaticMarkup(
    <ListaConversas
      conversas={conversas}
      busca=""
      onBusca={noop}
      onNova={noop}
      onAbrir={noop}
      agora={new Date('2026-11-01T12:00:00.000Z')}
      {...props}
    />,
  );

describe('ListaConversas', () => {
  it('nova conversa, busca e a lista com a ativa marcada', () => {
    const html = render({ ativa: '2' });
    expect(html).toContain('Nova conversa');
    expect(html).toContain('aria-label="Buscar conversa"');
    expect(html).toContain('Gasto de diesel');
    expect(html).toContain('há 2 h');
    expect(html).toMatch(/aria-current="true"[^>]*>.*Bloqueios em Sinop/);
    expect(html).toContain('min-h-11');
  });

  it('busca filtra; vazio diz por quê', () => {
    expect(render({ busca: 'sinop' })).not.toContain('Gasto de diesel');
    expect(render({ busca: 'xyz' })).toContain('Nenhuma conversa com esse nome.');
    expect(render({ conversas: [] })).toContain('Nenhuma conversa ainda.');
  });

  it('erro da lista aparece sem esconder o resto', () => {
    const html = render({ erro: 'Não deu para carregar suas conversas agora.' });
    expect(html).toContain('role="alert"');
    expect(html).toContain('Nova conversa');
  });
});
