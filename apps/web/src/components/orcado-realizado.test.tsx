import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { obterOrcadoRealizado } from '@/lib/dados';
import { OrcadoRealizadoCard } from './orcado-realizado';

describe('OrcadoRealizadoCard', () => {
  it('mostra as seis áreas, o total e a situação da meta', async () => {
    const dados = await obterOrcadoRealizado('mes');
    const html = renderToStaticMarkup(
      <OrcadoRealizadoCard dados={dados} hrefMes="/painel" hrefAno="/painel?orc=ano" />,
    );
    for (const area of ['ADM', 'Corporativo', 'Negócios Digitais', 'Máquinas', 'Peças', 'Serviços'])
      expect(html).toContain(area);
    expect(html).toContain('Total');
    expect(html).toMatch(/(Dentro|Acima) da meta/);
    expect(html).toContain('href="/painel?orc=ano"');
    expect(html).toContain('novembro/2026');
  });
});
