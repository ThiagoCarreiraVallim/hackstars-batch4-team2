import type { LinkComponent } from '@frota/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Pivo } from '@/lib/painel/agregar';
import { TabelaPivo } from './tabela-pivo';

const Link: LinkComponent = ({ children, ...p }) => <a {...p}>{children}</a>;
const pivo: Pivo = {
  colunas: [{ chave: '2026-01', rotulo: 'jan/26' }],
  totalColunas: 14,
  linhas: [{ chave: 'f1', rotulo: 'AMAZ01', valores: { '2026-01': 10 }, total: 10 }],
  totalPorColuna: { '2026-01': 10 },
  total: 10,
};

describe('TabelaPivo', () => {
  it('linhas, totais, corte de colunas e drill', () => {
    const html = renderToStaticMarkup(
      <TabelaPivo
        titulo="Combustível por unidade"
        descricao="As 25 maiores"
        pivo={pivo}
        formatar={(v) => `R$ ${v}`}
        hrefLinha={(c) => `/x?filial_id=${c}`}
        hrefColuna={(m) => `/x?de=${m}`}
        Link={Link}
      />,
    );
    expect(html).toContain('Mostrando 1 de 14 colunas');
    expect(html).toContain('href="/x?filial_id=f1"');
    expect(html).toContain('href="/x?de=2026-01"');
    expect(html).toContain('>Total<');
    expect(html.match(/R\$ 10/g)!.length).toBeGreaterThanOrEqual(4);
  });

  it('vazio', () => {
    const html = renderToStaticMarkup(
      <TabelaPivo
        titulo="T"
        pivo={{ ...pivo, linhas: [], totalColunas: 1 }}
        formatar={String}
        Link={Link}
      />,
    );
    expect(html).toContain('Sem dados no período escolhido.');
    expect(html).not.toContain('Mostrando');
  });
});
