import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FILTRO_TODOS, FiltroBar, PERIODOS_FILTRO } from './filtro-bar';

describe('FiltroBar', () => {
  it('mostra os chips de período com o ativo marcado', () => {
    const html = renderToStaticMarkup(<FiltroBar periodo="6m" />);
    expect(html).toContain('role="search"');
    for (const p of PERIODOS_FILTRO) expect(html).toContain(`>${p.rotulo}<`);
    expect(html).toMatch(/data-state="on"[^>]*>6 meses|>6 meses</);
    expect(html.match(/data-state="on"/g)).toHaveLength(1);
    expect(html).toContain('h-11');
  });

  it('renderiza um select por filtro com label ligado', () => {
    const html = renderToStaticMarkup(
      <FiltroBar
        comPeriodo={false}
        filtros={[
          {
            chave: 'filial',
            rotulo: 'Filial',
            valor: 'manaus',
            opcoes: [{ valor: 'manaus', rotulo: 'Manaus' }],
          },
          { chave: 'departamento', rotulo: 'Departamento', opcoes: [] },
        ]}
        acoes={<button>Limpar</button>}
      />,
    );
    expect(html).not.toContain('Mês atual');
    expect(html).toContain('for="filtro-filial"');
    expect(html).toContain('id="filtro-filial"');
    expect(html).toContain('for="filtro-departamento"');
    expect(html).toContain('<button>Limpar</button>');
    expect(FILTRO_TODOS).toBe('todos');
  });

  it('recolhido: linha "Mostrando" e botão com a contagem; painel só quando aberto', () => {
    const fechado = renderToStaticMarkup(
      <FiltroBar
        comPeriodo={false}
        recolhido={{ resumo: 'Grupo · 12 meses completos', ativos: 2, dica: 'mês atual parcial' }}
      >
        <span>extra</span>
      </FiltroBar>,
    );
    expect(fechado).toContain('Mostrando:');
    expect(fechado).toContain('Grupo · 12 meses completos');
    expect(fechado).toContain('mês atual parcial');
    expect(fechado).toContain('Filtros (2)');
    expect(fechado).toContain('aria-expanded="false"');
    expect(fechado).not.toContain('role="search"');
    expect(fechado).not.toContain('extra');

    const aberto = renderToStaticMarkup(
      <FiltroBar comPeriodo={false} recolhido={{ resumo: 'Grupo', abertoInicial: true }}>
        <span>extra</span>
      </FiltroBar>,
    );
    expect(aberto).toContain('aria-expanded="true"');
    expect(aberto).toContain('role="search"');
    expect(aberto).toContain('<span>extra</span>');
    expect(aberto).toContain('Filtros (0)');
  });
});
