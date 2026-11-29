import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGORA, documento, veiculo } from '@/lib/campo/__fixtures__/campo';
import { montarCrlv, type CrlvDados } from '@/lib/campo/crlv';
import { DialogCrlv, linhasCrlv } from './dialog-crlv';

const dados = (montarCrlv([documento()], veiculo, AGORA) as { dados: CrlvDados }).dados;

describe('DialogCrlv', () => {
  it('botão que abre o CRLV digital', () => {
    expect(renderToStaticMarkup(<DialogCrlv dados={dados} />)).toContain('Ver CRLV digital');
    expect(renderToStaticMarkup(<DialogCrlv dados={dados} rotulo="Ver CRLV" />)).toContain(
      'Ver CRLV',
    );
  });

  it('linhas do modal: placa, modelo, combustível, propriedade, exercício e validade', () => {
    expect(linhasCrlv(dados)).toEqual([
      ['Placa', 'TST-1A23'],
      ['Modelo', 'Picape Teste'],
      ['Combustível', 'Flex (gasolina e etanol)'],
      ['Propriedade', 'Frota própria'],
      ['Exercício', '2025'],
      ['Válido até', '31/10/2026'],
    ]);
  });
});
