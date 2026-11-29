import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGORA, VEICULO_ID, crlvMeta, veiculo } from '@/lib/campo/__fixtures__/campo';
import { montarCrlv } from '@/lib/campo/crlv';
import { CardCrlv } from './card-crlv';

describe('CardCrlv', () => {
  it('liberado: pílula, tabela, CRLV digital e Baixar pela rota da web', () => {
    const html = renderToStaticMarkup(<CardCrlv crlv={montarCrlv(crlvMeta(), veiculo, AGORA)} />);
    expect(html).toContain('Documento do veículo (CRLV)');
    expect(html).toContain('Em dia');
    expect(html).toContain('TST-1A23');
    expect(html).toContain('31/10/2026');
    expect(html).toContain('Ver CRLV digital');
    expect(html).toContain(`href="/veiculos/${VEICULO_ID}/crlv"`);
    expect(html).toContain('Baixar CRLV');
  });

  it('não disponível', () => {
    const html = renderToStaticMarkup(<CardCrlv crlv={{ liberado: false }} />);
    expect(html).toContain('Não disponível');
    expect(html).toContain('A empresa ainda não disponibilizou o CRLV deste veículo.');
  });
});
