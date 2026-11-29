import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { carregarResumoFiliais, resumirFiliais } from './filiais';

const f = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `f${i}`, nome: `Filial ${i}` }));

describe('selo de filial do cabeçalho', () => {
  it('quem vê a frota inteira lê "Todas (N)"', () => {
    expect(resumirFiliais(f(20), ['gestao_frota'])).toEqual({ tipo: 'ok', rotulo: 'Todas (20)' });
    expect(resumirFiliais(f(0), ['diretoria'])).toEqual({ tipo: 'ok', rotulo: 'Todas (0)' });
  });

  it('área restrita: nome da filial, contagem ou nenhuma', () => {
    expect(resumirFiliais(f(1), ['gestor_filial'])).toEqual({ tipo: 'ok', rotulo: 'Filial 0' });
    expect(resumirFiliais(f(2), ['gestor_filial'])).toEqual({ tipo: 'ok', rotulo: '2 filiais' });
    expect(resumirFiliais([], ['gestor_filial'])).toEqual({ tipo: 'nenhuma' });
  });

  it('falha da API vira "erro" sem derrubar a casca', async () => {
    expect(await carregarResumoFiliais({ filiais: async () => f(1) }, ['condutor'])).toEqual({
      tipo: 'ok',
      rotulo: 'Filial 0',
    });
    expect(
      await carregarResumoFiliais(
        { filiais: () => Promise.reject(new ApiError(502, 'fora do ar')) },
        [],
      ),
    ).toEqual({ tipo: 'erro', mensagem: 'fora do ar' });
    expect(
      await carregarResumoFiliais({ filiais: () => Promise.reject(new Error('zod')) }, []),
    ).toEqual({ tipo: 'erro', mensagem: 'Resposta fora do formato esperado.' });
  });
});
