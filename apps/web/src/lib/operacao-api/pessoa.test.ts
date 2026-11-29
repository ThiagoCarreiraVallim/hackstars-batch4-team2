import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { ApiError, fichaPessoaSchema } from './api';
import { carregarFichaPessoa, querRevelar, rotuloPapel, seloCnh } from './pessoa';
import { PESSOA_ID, fichaApi } from './__fixtures__/respostas';

const ficha = fichaPessoaSchema.parse(fichaApi());
const falha = (e: unknown) => ({ fichaPessoa: () => Promise.reject(e) });

describe('carregarFichaPessoa', () => {
  it('ok e repassa o pedido de revelar', async () => {
    const pedidos: boolean[] = [];
    const api = {
      fichaPessoa: async (_id: string, revelar?: boolean) => {
        pedidos.push(Boolean(revelar));
        return ficha;
      },
    };
    expect(await carregarFichaPessoa(api, PESSOA_ID, true)).toEqual({ ok: true, ficha });
    expect(pedidos).toEqual([true]);
  });

  it('id inválido não chama a API; 404, 403, outro erro e fora do contrato', async () => {
    expect(await carregarFichaPessoa(falha(new Error('não chama')), 'abc', false)).toMatchObject({
      ok: false,
      motivo: 'nao_encontrada',
    });
    expect(
      await carregarFichaPessoa(falha(new ApiError(404, 'x')), PESSOA_ID, false),
    ).toMatchObject({
      motivo: 'nao_encontrada',
    });
    expect(await carregarFichaPessoa(falha(new ApiError(403, 'sem')), PESSOA_ID, false)).toEqual({
      ok: false,
      motivo: 'proibido',
      mensagem: 'sem',
    });
    expect(await carregarFichaPessoa(falha(new ApiError(502, 'fora')), PESSOA_ID, false)).toEqual({
      ok: false,
      motivo: 'erro',
      mensagem: 'fora',
    });
    expect(await carregarFichaPessoa(falha(new ZodError([])), PESSOA_ID, false)).toMatchObject({
      motivo: 'erro',
      mensagem: 'A API respondeu fora do formato esperado.',
    });
    await expect(carregarFichaPessoa(falha(new Error('bug')), PESSOA_ID, false)).rejects.toThrow(
      'bug',
    );
  });
});

describe('apresentação', () => {
  it('querRevelar aceita 1 ou true', () => {
    expect(querRevelar({ revelar: '1' })).toBe(true);
    expect(querRevelar({ revelar: 'true' })).toBe(true);
    expect(querRevelar({ revelar: 'sim' })).toBe(false);
    expect(querRevelar({})).toBe(false);
  });

  it('selo da CNH por situação e rótulo do papel', () => {
    const a = (situacao: string, motivo = '') => ({ situacao, dias: 1, motivo }) as never;
    expect(seloCnh(a('vencido'))).toEqual({ variante: 'critico', texto: 'CNH vencida' });
    expect(seloCnh(a('vencendo', 'Vence em 3 dias.'))).toEqual({
      variante: 'atencao',
      texto: 'Vence em 3 dias.',
    });
    expect(seloCnh(a('em_dia'))).toEqual({ variante: 'ok', texto: 'CNH válida' });
    expect(seloCnh(a('sem_data')).variante).toBe('neutro');
    expect(rotuloPapel('gestor_filial')).toBe('Gestor de departamento');
  });
});
