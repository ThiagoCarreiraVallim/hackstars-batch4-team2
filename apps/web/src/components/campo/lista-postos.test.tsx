import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { posto, regra } from '@/lib/campo/__fixtures__/campo';
import { maisBaratos, type Recomendacao } from '@/lib/campo/postos';
import { CardPostos, CardRegras } from './lista-postos';

const recomendacao = (extra: Partial<Recomendacao> = {}): Recomendacao => ({
  produto: 'etanol',
  combustivel: 'flex',
  postos: maisBaratos(
    [
      posto(1, [{ produto: 'etanol', preco: 4.09 }]),
      posto(3, [{ produto: 'etanol', preco: 4.19 }]),
    ],
    'etanol',
  ),
  comparacao: { vence: 'etanol', percentual: 68 },
  ...extra,
});

const html = (r: Recomendacao, cidade: string | null = 'Cidade Teste') =>
  renderToStaticMarkup(<CardPostos carga={{ ok: true, dado: r }} cidade={cidade} />);

describe('CardPostos', () => {
  it('lista os postos com preço, selo, endereço, atualização e rota', () => {
    const h = html(recomendacao());
    expect(h).toContain('Postos recomendados');
    expect(h).toContain('Etanol compensa: 68 % do preço da gasolina.');
    expect(h).toContain('Posto Teste 1');
    expect(h).toContain('Av. Exemplo, 100, Centro');
    expect(h).toContain('R$ 4,09');
    expect(h).toContain('o litro · Etanol');
    expect(h).toContain('atualizado 26/11 06:00');
    expect(h.indexOf('Melhor escolha')).toBeLessThan(h.indexOf('Posto Teste 3'));
    expect(h).toContain('>Boa<');
    expect(h).toMatch(
      /<a(?=[^>]*aria-label="Abrir Posto Teste 1 no Google Maps")(?=[^>]*target="_blank")(?=[^>]*rel="noopener")(?=[^>]*size-11)/,
    );
    expect(h).toContain('destination=Posto%20Teste%203');
    expect(h).toContain('Preços informados pelos postos ao Prime.');
    expect(h).not.toContain('dados simulados');
  });

  it('mostra quando a gasolina compensa', () => {
    const h = html(recomendacao({ comparacao: { vence: 'gasolina', percentual: 80 } }));
    expect(h).toContain('Gasolina compensa: o etanol está a 80 % do preço da gasolina.');
  });

  it('posto simulado não ganha etiqueta', () => {
    const r = recomendacao();
    const primeiro = r.postos[0]!;
    r.postos[0] = { ...primeiro, posto: { ...primeiro.posto, simulado: true } };
    expect(html(r)).not.toContain('simulad');
  });

  it('vazio: avisa e oferece a busca no mapa', () => {
    const h = html(
      { produto: 'diesel', combustivel: 'diesel', postos: [], comparacao: null },
      'Cidade Teste',
    );
    expect(h).toContain('Nenhum posto com preço para diesel em Cidade Teste.');
    expect(h).toContain('Ver postos perto de mim');
    expect(h).toContain(
      'href="https://www.google.com/maps/search/?api=1&amp;query=posto%20de%20combust%C3%ADvel"',
    );
    expect(h).toContain('target="_blank"');
  });

  it('erro e sem permissão', () => {
    expect(
      renderToStaticMarkup(<CardPostos carga={{ ok: false, proibido: false }} cidade={null} />),
    ).toContain('Não foi possível carregar os postos recomendados. Tente de novo.');
    expect(
      renderToStaticMarkup(<CardPostos carga={{ ok: false, proibido: true }} cidade={null} />),
    ).toContain('Seu perfil não pode ver isto.');
  });
});

describe('CardRegras', () => {
  const veiculo = { modelo: 'Picape Teste', capacidadeTanqueL: 55 };

  it('mostra a regra vigente com o tanque', () => {
    const h = renderToStaticMarkup(
      <CardRegras carga={{ ok: true, dado: regra }} veiculo={veiculo} />,
    );
    expect(h).toContain('Regras do posto');
    expect(h).toContain('06:00 às 22:00, intervalo de 120 min, máximo de 2 por dia.');
    expect(h).toContain('Tanque do Picape Teste: 55 L.');
    expect(h).toContain('data-variant="ia"');
  });

  it('sem regra cadastrada', () => {
    const h = renderToStaticMarkup(
      <CardRegras carga={{ ok: true, dado: null }} veiculo={veiculo} />,
    );
    expect(h).toContain('Nenhuma regra de abastecimento cadastrada.');
  });

  it('erro', () => {
    const h = renderToStaticMarkup(
      <CardRegras carga={{ ok: false, proibido: false }} veiculo={veiculo} />,
    );
    expect(h).toContain('Não foi possível carregar as regras do posto. Tente de novo.');
  });
});
