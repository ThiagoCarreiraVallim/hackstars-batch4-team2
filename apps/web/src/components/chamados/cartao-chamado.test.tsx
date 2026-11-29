import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/acoes-chamados', () => ({
  tratarChamado: vi.fn(),
  resolverChamado: vi.fn(),
  trocarResponsavel: vi.fn(),
  reabrirChamado: vi.fn(),
}));

import { chamado } from '@/lib/chamados-api/__fixtures__/chamado';
import { CartaoChamado } from './cartao-chamado';

const AGORA = new Date('2026-11-27T12:00:00.000Z');

describe('CartaoChamado', () => {
  it('protocolo em mono, selo de prazo, categoria e placa, descrição em 3 linhas e autoria', () => {
    const html = renderToStaticMarkup(
      <CartaoChamado chamado={chamado()} agora={AGORA} podeReabrir={false} />,
    );
    expect(html).toMatch(/font-mono[^>]*>OS-20261126-0007</);
    expect(html).toContain('Prazo de 3 dias');
    expect(html).toContain('data-variant="neutro"');
    expect(html).toContain('Pneu · <strong>TST-1A23</strong>');
    expect(html).toMatch(/line-clamp-3[^>]*>Pneu dianteiro murcho/);
    expect(html).toContain('Por Fulano Teste · WhatsApp · Responsável: a definir');
    expect(html).toContain('Evidências do OS-20261126-0007: 1');
    expect(html).toContain('>Tratar</button>');
  });
  it('Atrasado com Badge crítico e "vence hoje" no último dia', () => {
    const atrasado = renderToStaticMarkup(
      <CartaoChamado
        chamado={chamado({ prazo_em: '2026-11-27T11:00:00.000Z' })}
        agora={AGORA}
        podeReabrir={false}
      />,
    );
    expect(atrasado).toContain('data-variant="critico"');
    expect(atrasado).toContain('Atrasado');
    const hoje = renderToStaticMarkup(
      <CartaoChamado
        chamado={chamado({ prazo_em: '2026-11-27T20:00:00.000Z' })}
        agora={AGORA}
        podeReabrir={false}
      />,
    );
    expect(hoje).toContain('Prazo de 3 dias · vence hoje');
  });
  it('canal App, autor sem cadastro, sem veículo e responsável definido', () => {
    const html = renderToStaticMarkup(
      <CartaoChamado
        chamado={chamado({
          canal: 'formulario',
          autor: null,
          aberto_por: 'Ciclano Teste',
          placa: null,
          categoria_nome: null,
          etapa: 'em_tratamento',
          status: 'em_andamento',
          responsavel: 'Oficina interna',
        })}
        agora={AGORA}
        podeReabrir={false}
      />,
    );
    expect(html).toContain('pneus · <strong>sem veículo</strong>');
    expect(html).toContain('Por Ciclano Teste · App · Responsável: Oficina interna');
    expect(html).toContain('>Resolver</button>');
  });
});
