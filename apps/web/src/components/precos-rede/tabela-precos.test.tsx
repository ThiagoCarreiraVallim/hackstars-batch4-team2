import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PRECOS_REDE } from '@/lib/precos-rede/__fixtures__/respostas';
import { precoRedeSchema } from '@/lib/precos-rede/tela';
import { TabelaPrecosRede } from './tabela-precos';

describe('TabelaPrecosRede', () => {
  it('cidade, combustível, menor, média, posto mais barato, postos e coleta', () => {
    const html = renderToStaticMarkup(
      <TabelaPrecosRede linhas={PRECOS_REDE.map((p) => precoRedeSchema.parse(p))} />,
    );
    expect(html).toContain('Cuiabá · MT');
    expect(html).toContain('Diesel S10');
    expect(html).toMatch(/R\$\s6,19/);
    expect(html).toMatch(/R\$\s6,39/);
    expect(html).toContain('Posto Avenida');
    expect(html).toContain('preço corrigido no Cadastro');
    expect(html).toContain('28/11/2026');
    expect(html).toContain('sem cidade');
  });

  it('vazio', () => {
    expect(renderToStaticMarkup(<TabelaPrecosRede linhas={[]} />)).toContain(
      'Nenhum preço com esse filtro.',
    );
  });
});
