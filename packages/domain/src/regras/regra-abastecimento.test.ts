import { describe, expect, it } from 'vitest';
import {
  escolherRegraAbastecimento,
  faixaKmL,
  type RegraAbastecimentoBase,
} from './regra-abastecimento';

const regra = (r: Partial<RegraAbastecimentoBase> & { id: string }) => ({
  escopo: 'geral' as const,
  filialId: null,
  veiculoId: null,
  ativo: true,
  versao: 1,
  faixasKmL: {},
  ...r,
});

const VEICULO = { id: 'v1', filialId: 'f1' };

describe('escolherRegraAbastecimento', () => {
  it('veículo > filial > geral, ignorando inativas e de outros', () => {
    const regras = [
      regra({ id: 'geral' }),
      regra({ id: 'filial', escopo: 'filial', filialId: 'f1' }),
      regra({ id: 'outra-filial', escopo: 'filial', filialId: 'f2' }),
      regra({ id: 'veiculo-inativa', escopo: 'veiculo', veiculoId: 'v1', ativo: false }),
    ];
    expect(escolherRegraAbastecimento(regras, VEICULO)?.id).toBe('filial');
    regras.push(regra({ id: 'veiculo', escopo: 'veiculo', veiculoId: 'v1' }));
    expect(escolherRegraAbastecimento(regras, VEICULO)?.id).toBe('veiculo');
    expect(escolherRegraAbastecimento(regras, { id: 'v9', filialId: 'f9' })?.id).toBe('geral');
  });

  it('no mesmo nível, a versão maior; nenhuma = null', () => {
    const regras = [regra({ id: 'v1', versao: 1 }), regra({ id: 'v3', versao: 3 })];
    expect(escolherRegraAbastecimento(regras, VEICULO)?.id).toBe('v3');
    expect(escolherRegraAbastecimento([], VEICULO)).toBeNull();
  });
});

describe('faixaKmL', () => {
  const r = { faixasKmL: { gasolina: { min: 9, max: 13 }, diesel: { min: 5, max: 13 } } };
  it('por combustível; flex usa gasolina', () => {
    expect(faixaKmL(r, 'diesel')).toEqual({ min: 5, max: 13 });
    expect(faixaKmL(r, 'flex')).toEqual({ min: 9, max: 13 });
    expect(faixaKmL(r, 'etanol')).toBeNull();
    expect(faixaKmL(r, 'querosene')).toBeNull();
    expect(faixaKmL(null, 'diesel')).toBeNull();
    expect(faixaKmL(r, null)).toBeNull();
  });
});
