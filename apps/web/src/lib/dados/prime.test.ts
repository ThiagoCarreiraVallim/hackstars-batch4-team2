import { validarCnpj } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { POSTOS_REDE } from './__fixtures__/postos';
import {
  CIDADES_REDE,
  cadastroPrime,
  listarPrecosRede,
  tomTransacao,
  transacoesPrime,
  unidadeDaCidade,
} from './prime';

const V = {
  id: '11111111-0000-4000-8000-000000000001',
  placa: 'QBX4F21',
  filial: 'Sinop',
  departamento: 'servicos',
  contrato: 'localiza',
  kmAtual: 84_312,
  modelo: 'Hilux',
};

describe('dados do Prime (mock no formato real)', () => {
  it('unidade e subunidade no padrão do Prime', () => {
    expect(unidadeDaCidade('Lucas do Rio Verde')).toBe('LRV01');
    expect(unidadeDaCidade('Matupá')).toBe('MAT01');
    const c = cadastroPrime(V, 0);
    expect(c).toMatchObject({
      codigo: 1,
      unidade: 'SIN01',
      subunidade: 'SIN01 - SERVICOS',
      vinculo: 'locado',
    });
    expect(c.cartaoFinal).toMatch(/^\d{4}$/);
    expect(c.saldoContratado).toBe(800);
    expect(cadastroPrime({ ...V, contrato: 'proprio', departamento: 'x' }, 1)).toMatchObject({
      vinculo: 'proprio',
      subunidade: 'SIN01 - SERVICOS',
      saldoContratado: null,
    });
    expect(cadastroPrime(V, 0)).toEqual(cadastroPrime(V, 0));
  });

  it('transações com status, motivo classificado e km decrescente', () => {
    const ts = transacoesPrime(V, 'diesel');
    expect(ts).toHaveLength(8);
    expect(ts.every((t) => t.produto === 'DIESEL S10')).toBe(true);
    const bloqueada = ts.find((t) => !t.aprovada)!;
    expect(bloqueada.motivo).toBeTruthy();
    expect(bloqueada.mensagemPrime).toBeTruthy();
    expect(bloqueada.codigoBloqueio).not.toBe('outro');
    expect(tomTransacao(bloqueada)).toEqual({ rotulo: 'Bloqueada', tom: 'critico' });
    expect(tomTransacao({ aprovada: true }).tom).toBe('sucesso');
    for (let i = 1; i < ts.length; i++) {
      expect(ts[i]!.ocorridoEm < ts[i - 1]!.ocorridoEm).toBe(true);
      expect(ts[i]!.km).toBeLessThanOrEqual(ts[i - 1]!.km);
    }
    expect(ts.every((t) => t.cidade === 'Sinop')).toBe(true);
    const fora = transacoesPrime({ ...V, filial: 'Colíder', modelo: 'Mobi' }, null, 3);
    expect(fora).toHaveLength(3);
    expect(fora.every((t) => t.produto !== 'DIESEL S10')).toBe(true);
  });

  it('preços da rede: CNPJ válido, filtro por cidade e por produto (mais barato primeiro)', async () => {
    expect(POSTOS_REDE.every((p) => validarCnpj(p.cnpj))).toBe(true);
    expect(CIDADES_REDE[0]).toBe('Alta Floresta');
    expect(await listarPrecosRede()).toHaveLength(POSTOS_REDE.length);
    const sinop = await listarPrecosRede({ cidade: 'Sinop' });
    expect(sinop.every((p) => p.cidade === 'Sinop')).toBe(true);
    const diesel = await listarPrecosRede({ produto: 'diesel_s10' });
    expect(diesel.length).toBeLessThan(POSTOS_REDE.length);
    const precos = diesel.map((p) => p.precoFiltro!);
    expect([...precos].sort((a, b) => a - b)).toEqual(precos);
    expect((await listarPrecosRede({ produto: 'arla' })).length).toBe(POSTOS_REDE.length);
  });
});
