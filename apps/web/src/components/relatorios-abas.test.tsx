import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { obterRelatorio } from '@/lib/dados';
import { AbaBloqueios, AbaFiliais, AbaGastos, AbaMetas } from './relatorios-abas';

describe('abas de relatórios', () => {
  it('renderiza as quatro abas', async () => {
    const r = await obterRelatorio('mes');
    const gastos = renderToStaticMarkup(<AbaGastos r={r} />);
    for (const t of ['Combustível', 'Manutenção', 'Locação', 'Gasto total'])
      expect(gastos).toContain(t);
    const filiais = renderToStaticMarkup(<AbaFiliais r={r} />);
    expect(filiais).toContain(r.linhas[0]!.filial);
    const metas = renderToStaticMarkup(<AbaMetas r={r} />);
    for (const t of ['Gastos × meta', 'Custo por km', 'Checklist em dia'])
      expect(metas).toContain(t);
    const bloq = renderToStaticMarkup(<AbaBloqueios r={r} />);
    expect(bloq).toContain('Bloqueios no período');
  });
  it('bloqueios vazios mostram mensagem', async () => {
    const r = await obterRelatorio('semana');
    const html = renderToStaticMarkup(
      <AbaBloqueios r={{ ...r, bloqueios: [], motivosBloqueio: [] }} />,
    );
    expect(html).toContain('Nenhum bloqueio neste período.');
  });
});
