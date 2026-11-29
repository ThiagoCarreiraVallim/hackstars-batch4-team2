import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGORA } from '@/lib/campo/__fixtures__/campo';
import { faixaCota, type CotaDoMes } from '@/lib/campo/cota';
import { CardCota } from './card-cota';

const base: CotaDoMes = {
  veiculo: {
    gasto: { litros: 80, reais: 472 },
    saldo: { usado: 900, contratado: 1000, percentual: 90, faixa: faixaCota(90) },
    atualizadoEm: new Date(AGORA.getTime() - 2 * 3_600_000),
  },
  pessoa: { gasto: { litros: 120, reais: 708 }, limiteLitros: null, faixa: null },
  kmNoMes: 640,
  simulado: false,
};

describe('CardCota', () => {
  it('veículo com saldo do Prime e pessoa sem limite', () => {
    const html = renderToStaticMarkup(<CardCota cota={base} agora={AGORA} />);
    expect(html).toContain('Do veículo');
    expect(html).toContain('R$ 472,00');
    expect(html).toContain('R$ 900,00 de R$ 1.000,00');
    expect(html).toContain('Quase no limite');
    expect(html).toContain('aria-valuenow="90"');
    expect(html).toContain('Prime · atualizado há 2 h');
    expect(html).toContain('Sua (pessoa)');
    expect(html).toContain('Sem limite definido pela gestão');
    expect(html).toContain('Km registrados no mês: 640 km');
    expect(html).toContain('href="/campo/postos"');
    expect(html).not.toContain('simulados');
  });

  it('sem saldo no Prime e com limite da pessoa', () => {
    const html = renderToStaticMarkup(
      <CardCota
        cota={{
          ...base,
          veiculo: { ...base.veiculo, saldo: null, atualizadoEm: null },
          pessoa: { ...base.pessoa, limiteLitros: 100, faixa: faixaCota(120) },
          kmNoMes: null,
          simulado: true,
        }}
        agora={AGORA}
      />,
    );
    expect(html).toContain('Saldo do cartão não informado pelo Prime');
    expect(html).toContain('120 L de 100 L');
    expect(html).toContain('Acima da cota');
    expect(html).toContain('aria-valuenow="100"');
    expect(html).toContain('Km registrados no mês: —');
    expect(html).toContain('dados simulados');
  });
});
