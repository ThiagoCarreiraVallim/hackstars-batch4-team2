import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGORA, documento, veiculo } from '@/lib/campo/__fixtures__/campo';
import { montarCrlv } from '@/lib/campo/crlv';
import { CardCrlv } from './card-crlv';

describe('CardCrlv', () => {
  it('liberado: pílula, tabela e CRLV digital; Baixar só com arquivo', () => {
    const html = renderToStaticMarkup(
      <CardCrlv crlv={montarCrlv([documento()], veiculo, AGORA)} />,
    );
    expect(html).toContain('Documento do veículo (CRLV)');
    expect(html).toContain('Em dia');
    expect(html).toContain('TST-1A23');
    expect(html).toContain('31/10/2026');
    expect(html).toContain('Ver CRLV digital');
    expect(html).not.toContain('Baixar CRLV');
    const comArquivo = renderToStaticMarkup(
      <CardCrlv crlv={montarCrlv([documento({ url: '/arq/1' })], veiculo, AGORA)} />,
    );
    expect(comArquivo).toContain('href="/arq/1"');
    expect(comArquivo).toContain('Baixar CRLV');
  });

  it('não disponível', () => {
    const html = renderToStaticMarkup(<CardCrlv crlv={{ liberado: false }} />);
    expect(html).toContain('Não disponível');
    expect(html).toContain('A empresa ainda não disponibilizou o CRLV deste veículo.');
  });
});
