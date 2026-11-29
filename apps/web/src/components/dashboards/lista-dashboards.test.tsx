import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ListaDashboards, descricaoDoDashboard } from './lista-dashboards';

const base = {
  id: 'd1',
  nome: 'Semana da filial',
  compartilhadoCom: [],
  proprio: true,
  totalWidgets: 3,
  atualizadoEm: '2026-11-20T15:00:00.000Z',
};

describe('ListaDashboards', () => {
  it('cartões com link, número de widgets e o selo do compartilhado', () => {
    const html = renderToStaticMarkup(
      <ListaDashboards
        dashboards={[
          base,
          { ...base, id: 'd2', nome: 'Da frota', proprio: false, totalWidgets: 1 },
        ]}
        erro={null}
      />,
    );
    expect(html).toContain('href="/dashboards/d1"');
    expect(html).toContain('3 widgets · alterado em 20/11/2026');
    expect(html).toContain('Compartilhado com você');
    expect(html.match(/Compartilhado com você/g)).toHaveLength(1);
  });

  it('vazio leva ao assistente; erro vira alerta', () => {
    const vazio = renderToStaticMarkup(<ListaDashboards dashboards={[]} erro={null} />);
    expect(vazio).toContain('Nenhum dashboard ainda');
    expect(vazio).toContain('href="/assistente"');
    expect(renderToStaticMarkup(<ListaDashboards dashboards={[]} erro="Fora do ar." />)).toContain(
      'role="alert"',
    );
  });

  it('singular de widget', () => {
    expect(descricaoDoDashboard({ ...base, totalWidgets: 1 })).toMatch(/^1 widget ·/);
  });
});
