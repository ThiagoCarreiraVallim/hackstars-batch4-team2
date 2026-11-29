import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const { ChamadoCampoForm } = await import('./chamado-campo-form');

describe('ChamadoCampoForm', () => {
  it('começa sem tipo escolhido, com evidência recomendada e sem GPS nem áudio', () => {
    const html = renderToStaticMarkup(<ChamadoCampoForm placa="TST1A23" />);
    expect(html).toContain('Abrir chamado');
    expect(html).toContain('Veículo TST-1A23');
    expect(html).toContain('Tipo');
    expect(html).toContain('Escolha o tipo do problema');
    expect(html).toContain('name="categoria" value=""');
    expect(html).toContain('O que aconteceu');
    expect(html).toMatch(/<textarea[^>]*name="descricao"[^>]*required=""[^>]*maxLength="4000"/);
    expect(html).toContain('recomendada');
    expect(html).not.toContain('Prazo:');
    expect(html).toContain('Enviar chamado');
    expect(html).not.toMatch(/GPS|[Áá]udio/);
  });

  it('mostra prazo e prioridade da categoria e a obrigatoriedade de Pneu', () => {
    const html = renderToStaticMarkup(<ChamadoCampoForm categoriaInicial="Pneu" />);
    expect(html).toContain('name="categoria" value="Pneu"');
    expect(html).toContain('Prazo: 3 dia(s) · prioridade média');
    expect(html).toContain('obrigatória para Pneu');
    expect(html).not.toContain('Veículo ');
  });

  it('usa alvos de 44 px no tipo e no envio', () => {
    const html = renderToStaticMarkup(<ChamadoCampoForm categoriaInicial="Freio" />);
    expect(html).toContain('Prazo: 1 dia(s) · prioridade alta');
    expect(html).toContain('data-[size=default]:h-11');
    expect(html).toMatch(/<button[^>]*class="[^"]*h-11[^"]*"[^>]*type="submit"/);
  });
});
