import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AGORA, EMP_A, dadosFixture } from '@/lib/painel/__fixtures__/dados';
import { atalhosPeriodo, mesesSelecionaveis, periodoDe } from '@/lib/painel/periodo';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/painel',
  useSearchParams: () => new URLSearchParams(),
}));
const { FiltroPainel } = await import('./filtro-painel');

const base = {
  opcoes: dadosFixture().opcoes,
  filtros: { empresa: [EMP_A] },
  periodo: periodoDe({ de: '2026-01', ate: '2026-11' }, AGORA),
  atalhos: atalhosPeriodo(AGORA),
  meses: mesesSelecionaveis(AGORA),
  resumo: 'Empresa A · Ano 2026',
  ativos: 1,
  abertoInicial: true,
};

describe('FiltroPainel', () => {
  it('só o período da tela; empresa, unidade e setor ficam no filtro global do topo', () => {
    const html = renderToStaticMarkup(<FiltroPainel {...base} escopo={{ travado: false }} />);
    expect(html).toContain('Mostrando:');
    expect(html).toContain('Empresa A · Ano 2026');
    expect(html).toContain('mês atual parcial');
    expect(html).toContain('Filtros (1)');
    expect(html).toContain('12 meses completos');
    expect(html).toMatch(/aria-pressed="true"[^>]*>Ano 2026</);
    expect(html).toContain('for="filtro-de"');
    expect(html).toContain('for="filtro-ate"');
    expect(html).not.toContain('aria-label="Empresa"');
    expect(html).not.toContain('filtro-filial_id');
    expect(html).not.toContain('filtro-departamento');
  });

  it('gestor de filial: a mesma barra, sem pílulas de recorte (o cadeado fica no topo)', () => {
    const html = renderToStaticMarkup(
      <FiltroPainel {...base} filtros={{ empresa: [] }} escopo={{ travado: true }} />,
    );
    expect(html).not.toContain('Unidade: a sua');
    expect(html).not.toContain('aria-label="Empresa"');
    expect(html).toContain('aria-label="Período"');
  });

  it('recolhido por padrão', () => {
    const html = renderToStaticMarkup(
      <FiltroPainel {...base} abertoInicial={false} escopo={{ travado: false }} />,
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="search"');
  });
});
