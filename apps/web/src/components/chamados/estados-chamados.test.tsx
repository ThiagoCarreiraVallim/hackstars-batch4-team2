import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChamadosSemPermissao, KanbanCarregando } from './estados-chamados';

describe('estados da tela de chamados', () => {
  it('sem permissão', () => {
    const html = renderToStaticMarkup(<ChamadosSemPermissao />);
    expect(html).toContain('Sem permissão');
    expect(html).toContain('Seu perfil não atende chamados.');
  });
  it('carregando: esqueleto das 3 colunas (só a primeira no celular)', () => {
    const html = renderToStaticMarkup(<KanbanCarregando />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Carregando chamados');
    for (const t of ['Novos', 'Em tratamento', 'Resolvidos']) expect(html).toContain(t);
    expect(html.match(/data-slot="skeleton"/g)).toHaveLength(12);
    expect(html.match(/hidden gap-3 py-4 md:flex/g)).toHaveLength(2);
  });
});
