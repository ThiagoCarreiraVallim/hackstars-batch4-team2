import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  AbrirNoPainel,
  MolduraArtefato,
  RodapeArtefato,
  TabelaAlternativa,
  textoDoRecorte,
} from './moldura';

describe('textoDoRecorte', () => {
  it('período e área; sem área, "Toda a sua área"', () => {
    expect(
      textoDoRecorte({ periodo: 'out/2026', empresa: 'AM', unidade: 'Sinop', setor: 'Serviços' }),
    ).toBe('out/2026 · Empresa: AM · Unidade: Sinop · Setor: Serviços');
    expect(textoDoRecorte({ periodo: null })).toBe('Toda a sua área');
  });
});

describe('peças do cartão', () => {
  it('botão "Abrir no painel" com alvo de 44 px no celular', () => {
    const html = renderToStaticMarkup(<AbrirNoPainel href="/painel?de=2026-10" />);
    expect(html).toContain('href="/painel?de=2026-10"');
    expect(html).toContain('h-11');
  });

  it('rodapé sem destino nem ações não mostra botão', () => {
    const html = renderToStaticMarkup(
      <RodapeArtefato recorte={{ periodo: 'out/2026' }} destino={null} nota="Prime" />,
    );
    expect(html).toContain('Prime');
    expect(html).not.toContain('Abrir no painel');
  });

  it('moldura com título, subtítulo e conteúdo', () => {
    const html = renderToStaticMarkup(
      <MolduraArtefato titulo="T" subtitulo="S" recorte={{ periodo: null }} destino="/painel">
        <p>corpo</p>
      </MolduraArtefato>,
    );
    expect(html).toContain('<h3>T</h3>');
    expect(html).toContain('S');
    expect(html).toContain('<p>corpo</p>');
    expect(html).toContain('Abrir no painel');
  });

  it('tabela alternativa do gráfico', () => {
    const html = renderToStaticMarkup(
      <TabelaAlternativa
        legenda="Gasto"
        colunas={['Unidade', 'Valor']}
        linhas={[['Sinop', 'R$ 1,00']]}
      />,
    );
    expect(html).toContain('Ver como tabela');
    expect(html).toContain('scope="col"');
    expect(html).toContain('Sinop');
  });
});
