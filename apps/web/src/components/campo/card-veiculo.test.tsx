import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { semana, veiculo, VEICULO_ID } from '@/lib/campo/__fixtures__/campo';
import { CardVeiculo, textoVinculo } from './card-veiculo';

describe('CardVeiculo', () => {
  it('placa, modelo, vínculo, km, situação e checklist', () => {
    const html = renderToStaticMarkup(
      <CardVeiculo veiculo={{ ...veiculo, situacao: semana('vence_24h') }} />,
    );
    expect(html).toContain('TST-1A23');
    expect(html).toContain('text-[28px]');
    expect(html).toContain('Picape Teste · Próprio · 84.290 km');
    expect(html).toContain('Vence em menos de 24 h');
    expect(html).toContain(`/campo/checklist?veiculo_id=${VEICULO_ID}`);
    expect(html).toContain('veículo simulado');
  });

  it('vínculo pelo Prime ou pelo contrato', () => {
    expect(
      textoVinculo({ prime: { ...veiculo.prime!, vinculo: 'emprestado' }, contrato: null }),
    ).toBe('Emprestado');
    expect(textoVinculo({ prime: null, contrato: 'localiza' })).toBe('Locado');
    expect(textoVinculo({ prime: null, contrato: 'proprio' })).toBe('Próprio');
    expect(textoVinculo({ prime: null, contrato: null })).toBe('Vínculo não informado');
  });
});
