import { describe, expect, it } from 'vitest';
import {
  CABECALHO_PRECOS,
  CNPJ_POSTO,
  CNPJ_POSTO_2,
  cnpjFormatado,
  linhaPreco,
  relatorio,
} from './__fixtures__/prime';
import { importarPrecosRedePrime } from './precos-rede';

describe('importarPrecosRedePrime', () => {
  it('lê a matriz do RPA; ignora preço zero, colunas ANP e lavagem', () => {
    const r = importarPrecosRedePrime(
      relatorio([CABECALHO_PRECOS, linhaPreco()], 'precos_da_rede'),
    );
    expect(r.erros).toEqual([]);
    expect(r.coletadoEm?.toISOString()).toBe('2026-11-28T12:00:00.000Z');
    expect(r.validos).toEqual([
      {
        linha: 2,
        posto: {
          cnpj: CNPJ_POSTO,
          nome: 'AUTO POSTO TESTE',
          endereco: 'Av das Flores 100',
          cidade: 'CIDADE TESTE',
          telefone: '(66) 3500-0000',
          situacao: 'ATIVO',
          horario: '24 horas',
        },
        atualizadoEm: new Date('2026-11-27T20:40:00.000Z'),
        precos: [
          { produto: 'gasolina', preco: 6.39 },
          { produto: 'etanol', preco: 4.59 },
          { produto: 'diesel_s10', preco: 6.19 },
        ],
      },
    ]);
  });

  it('erros por linha: CNPJ, data, preço ilegível, repetido', () => {
    const r = importarPrecosRedePrime(
      relatorio([
        CABECALHO_PRECOS,
        linhaPreco({ CNPJ: '12', 'DATA ATUALIZAÇÃO POSTO': '--' }),
        linhaPreco({ CNPJ: cnpjFormatado(CNPJ_POSTO_2), GASOLINA: 'seis' }),
        linhaPreco(),
        linhaPreco(),
        linhaPreco({ CNPJ: cnpjFormatado(CNPJ_POSTO_2), POSTO: '' }),
      ]),
    );
    expect(r.validos.map((v) => v.linha)).toEqual([4]);
    expect(r.erros).toEqual([
      { linha: 2, mensagens: ['CNPJ inválido', 'DATA ATUALIZAÇÃO POSTO inválida'] },
      { linha: 3, mensagens: ['GASOLINA inválido'] },
      { linha: 5, mensagens: [`CNPJ repetido (já na linha 4)`] },
      { linha: 6, mensagens: ['posto.nome inválido'] },
    ]);
  });

  it('sem `data` e formato desconhecido', () => {
    expect(importarPrecosRedePrime([]).coletadoEm).toBeNull();
    expect(importarPrecosRedePrime({ x: 1 }).erros[0]!.linha).toBe(0);
  });
});
