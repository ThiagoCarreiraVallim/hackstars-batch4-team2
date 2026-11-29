import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KanbanAbas } from './kanban-abas';

describe('KanbanAbas', () => {
  const html = renderToStaticMarkup(
    <KanbanAbas
      colunas={[
        { etapa: 'novo', titulo: 'Novos', total: 2, conteudo: <p>coluna-novos</p> },
        { etapa: 'em_tratamento', titulo: 'Em tratamento', total: 0, conteudo: <p>coluna-trat</p> },
        { etapa: 'resolvido', titulo: 'Resolvidos', total: 5, conteudo: <p>coluna-res</p> },
      ]}
    />,
  );

  it('abas só no celular, com o contador de cada coluna', () => {
    expect(html).toMatch(/role="tablist"[^>]*class="[^"]*md:hidden/);
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toMatch(/Novos<span[^>]*>2<\/span>/);
    expect(html).toMatch(/Resolvidos<span[^>]*>5<\/span>/);
  });
  it('todas as colunas no HTML; no celular só a ativa aparece', () => {
    expect(html).toContain('coluna-novos');
    expect(html).toContain('coluna-trat');
    expect(html).toContain('coluna-res');
    expect(html).toMatch(/data-etapa="novo" class="min-w-0"/);
    expect(html).toMatch(/data-etapa="em_tratamento" class="min-w-0 hidden md:block"/);
  });
});
