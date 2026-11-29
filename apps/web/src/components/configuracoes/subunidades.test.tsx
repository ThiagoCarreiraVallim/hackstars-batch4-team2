import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { listarSubunidades, reiniciarConfiguracoes } from '@/lib/dados';
import { Subunidades } from './subunidades';

describe('Subunidades', () => {
  it('abas por tipo com contagem, tabela e formulário de cadastro', async () => {
    reiniciarConfiguracoes();
    const html = renderToStaticMarkup(
      <Subunidades subunidades={await listarSubunidades()} tipo="centro_custo" acao={vi.fn()} />,
    );
    expect(html).toContain('Filiais · 20');
    expect(html).toContain('Negócios Digitais');
    expect(html).toContain('href="/configuracoes?aba=subunidades&amp;tipo=filial"');
    expect(html).toContain('Nova subunidade');
    expect(html).toContain('Cadastrar');
  });
});
