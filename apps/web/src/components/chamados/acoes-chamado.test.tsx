import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acoes-chamados', () => ({
  tratarChamado: vi.fn(),
  resolverChamado: vi.fn(),
  trocarResponsavel: vi.fn(),
  reabrirChamado: vi.fn(),
}));

import { AcoesChamado } from './acoes-chamado';

const base = { id: 'c1', protocolo: 'OS-20261126-0007', responsavel: null, podeReabrir: false };

describe('AcoesChamado', () => {
  it('em Novos: Select de responsável + Tratar, com alvo de 44 px', () => {
    const html = renderToStaticMarkup(<AcoesChamado {...base} etapa="novo" />);
    expect(html).toContain('aria-label="Responsável pelo OS-20261126-0007"');
    expect(html).toContain('>Responsável</span>');
    expect(html).toContain('>Tratar</button>');
    expect(html).toContain('h-11');
    expect(html).not.toContain('Resolver');
  });
  it('em Em tratamento: Resolver e o responsável atual no Select', () => {
    const html = renderToStaticMarkup(
      <AcoesChamado {...base} etapa="em_tratamento" responsavel="Borracharia" />,
    );
    expect(html).toContain('>Resolver</button>');
    // valor escolhido: sem placeholder (o Radix só pinta o texto depois de montar)
    expect(html).not.toContain('>Responsável</span>');
    expect(html).not.toContain('Tratar');
  });
  it('em Resolvidos: Reabrir só para quem pode', () => {
    expect(
      renderToStaticMarkup(<AcoesChamado {...base} etapa="resolvido" podeReabrir />),
    ).toContain('>Reabrir</button>');
    expect(renderToStaticMarkup(<AcoesChamado {...base} etapa="resolvido" />)).toBe('');
    expect(renderToStaticMarkup(<AcoesChamado {...base} etapa="cancelado" podeReabrir />)).toBe('');
  });
});
