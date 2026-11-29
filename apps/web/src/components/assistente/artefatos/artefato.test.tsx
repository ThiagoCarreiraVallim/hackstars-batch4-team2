import type { EventoArtifact } from '@frota/domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TODOS, UUID_FILIAL, UUID_VEICULO, evento } from '@/lib/assistente/__fixtures__/chat';
import { NOMES_VAZIOS } from '@/lib/assistente/destino';
import { Artefato } from './artefato';

const PERMITIDOS = ['/painel', '/gastos/total', '/veiculos', '/chamados'];

const render = (a: EventoArtifact, nome?: string, args: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    <Artefato
      artefato={a}
      chamada={nome ? { id: a.toolCallId, nome, args } : undefined}
      permitidos={PERMITIDOS}
      nomes={{ ...NOMES_VAZIOS, unidades: { [UUID_FILIAL]: 'AM Sinop' } }}
    />,
  );

describe('Artefato', () => {
  it.each(TODOS.map((a) => [a.kind, a] as const))('desenha o kind %s com o título', (_, a) => {
    const html = render(evento(a));
    expect(html).toContain(a.title);
    expect(html).toContain('data-slot="card"');
  });

  it('metric: KpiCard com valor, variação e o recorte da chamada', () => {
    const html = render(evento(TODOS[0]), 'gastos_por_periodo', { filial_id: UUID_FILIAL });
    expect(html).toContain('R$ 12.345,67');
    expect(html).toContain('+12,5%');
    expect(html).toContain('out/2026 · Unidade: AM Sinop');
    expect(html).toContain(
      `href="/gastos/total?de=2026-10&amp;ate=2026-10&amp;filial_id=${UUID_FILIAL}"`,
    );
    expect(html).toContain('Abrir no painel');
  });

  it('list: item de veículo abre a ficha', () => {
    const html = render(evento(TODOS[5]), 'buscar_veiculo');
    expect(html).toContain(`href="/veiculos/${UUID_VEICULO}"`);
  });

  it('ações extras vão no rodapé de cada kind (menos file)', () => {
    for (const a of TODOS) {
      const html = renderToStaticMarkup(
        <Artefato
          artefato={evento(a)}
          permitidos={[]}
          nomes={NOMES_VAZIOS}
          acoes={<button type="button">Fixar no painel</button>}
        />,
      );
      expect(html.includes('Fixar no painel'), a.kind).toBe(a.kind !== 'file');
    }
  });

  it('file: sem "Abrir no painel" (o cartão é o download)', () => {
    const html = render(evento(TODOS[7]));
    expect(html).not.toContain('Abrir no painel');
    expect(html).toContain('Baixar');
  });

  it('kind desconhecido é descartado, sem cartão quebrado', () => {
    const desconhecido = {
      toolCallId: 'c',
      kind: 'mapa',
      title: 'Mapa',
    } as unknown as EventoArtifact;
    expect(render(desconhecido)).toBe('');
  });
});
