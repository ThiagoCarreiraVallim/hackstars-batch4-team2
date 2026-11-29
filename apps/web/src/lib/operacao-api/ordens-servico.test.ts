import { describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { ApiError, ordemServicoSchema } from './api';
import { carregarOrdens, cadastrarOs, corpoOs, entradaOsSchema, hojeMt } from './ordens-servico';
import { VEICULO_ID, ordemApi } from './__fixtures__/respostas';

const valida = {
  placa: 'tst-1a23',
  tipo: 'manutencao',
  prioridade: 'alta',
  titulo: 'Troca de pastilha',
  descricao: '',
  prestador: ' Oficina Teste ',
  km: '18.000',
  valorPrevisto: '1.250,50',
  prazo: '2026-12-01',
};
const os = ordemServicoSchema.parse(ordemApi());

describe('entrada do formulário de OS', () => {
  it('normaliza placa, números e vazios', () => {
    expect(entradaOsSchema.parse(valida)).toEqual({
      placa: 'TST1A23',
      tipo: 'manutencao',
      prioridade: 'alta',
      titulo: 'Troca de pastilha',
      descricao: null,
      prestador: 'Oficina Teste',
      km: 18_000,
      valorPrevisto: 1250.5,
      prazo: '2026-12-01',
    });
    const vazios = entradaOsSchema.parse({ ...valida, km: '', valorPrevisto: '', prazo: '' });
    expect(vazios).toMatchObject({ km: null, valorPrevisto: null, prazo: null });
  });

  it('monta o corpo da API em snake_case', () => {
    expect(corpoOs(entradaOsSchema.parse(valida), VEICULO_ID)).toEqual({
      tipo: 'manutencao',
      prioridade: 'alta',
      titulo: 'Troca de pastilha',
      veiculo_id: VEICULO_ID,
      descricao: null,
      prestador: 'Oficina Teste',
      km: 18_000,
      valor_previsto: 1250.5,
      prazo: '2026-12-01',
    });
  });
});

describe('cadastrarOs', () => {
  const api = (extra: Record<string, unknown> = {}) => ({
    veiculoPorPlaca: vi.fn().mockResolvedValue({ id: VEICULO_ID, placa: 'TST1A23' }),
    criarOrdemServico: vi.fn().mockResolvedValue(os),
    ...extra,
  });

  it('grava com o id do veículo da placa', async () => {
    const a = api();
    expect(await cadastrarOs(a, valida)).toEqual({ ok: true, os });
    expect(a.veiculoPorPlaca).toHaveBeenCalledWith('TST1A23');
    expect(a.criarOrdemServico.mock.calls[0]![0]).toMatchObject({ veiculo_id: VEICULO_ID });
  });

  it('erros por campo sem chamar a API', async () => {
    const a = api();
    const r = await cadastrarOs(a, { ...valida, placa: 'x', titulo: 'a', valorPrevisto: '-1' });
    expect(r).toMatchObject({
      ok: false,
      erros: {
        placa: expect.any(String),
        titulo: expect.any(String),
        valorPrevisto: expect.any(String),
      },
    });
    expect(a.veiculoPorPlaca).not.toHaveBeenCalled();
  });

  it('placa fora da frota (ou da área) e recusa da API', async () => {
    expect(
      await cadastrarOs(api({ veiculoPorPlaca: vi.fn().mockResolvedValue(null) }), valida),
    ).toEqual({
      ok: false,
      erros: { placa: 'Placa não encontrada na sua frota.' },
    });
    const proibido = api({ criarOrdemServico: vi.fn().mockRejectedValue(new ApiError(403, 'x')) });
    expect(await cadastrarOs(proibido, valida)).toEqual({
      ok: false,
      mensagem: 'Seu perfil não pode cadastrar OS.',
    });
    const recusa = api({
      criarOrdemServico: vi.fn().mockRejectedValue(new ApiError(400, 'prazo')),
    });
    expect(await cadastrarOs(recusa, valida)).toMatchObject({
      mensagem: 'A API recusou a OS: prazo',
    });
    const bug = api({ criarOrdemServico: vi.fn().mockRejectedValue(new Error('bug')) });
    await expect(cadastrarOs(bug, valida)).rejects.toThrow('bug');
  });
});

describe('carregarOrdens', () => {
  it('ok, sem permissão, erro da API e fora do contrato', async () => {
    expect(await carregarOrdens({ ordensServico: async () => [os] })).toEqual({
      ok: true,
      ordens: [os],
    });
    expect(
      await carregarOrdens({ ordensServico: () => Promise.reject(new ApiError(403, 'sem')) }),
    ).toEqual({ ok: false, proibido: true, erro: 'sem' });
    expect(
      await carregarOrdens({ ordensServico: () => Promise.reject(new ApiError(502, 'fora')) }),
    ).toEqual({ ok: false, proibido: false, erro: 'fora' });
    expect(
      await carregarOrdens({ ordensServico: () => Promise.reject(new ZodError([])) }),
    ).toMatchObject({ ok: false, erro: 'A API respondeu fora do formato esperado.' });
    await expect(
      carregarOrdens({ ordensServico: () => Promise.reject(new Error('bug')) }),
    ).rejects.toThrow('bug');
  });
});

it('hojeMt: dia de Mato Grosso (UTC-4)', () => {
  expect(hojeMt(new Date('2026-11-29T02:00:00Z'))).toBe('2026-11-28');
  expect(hojeMt(new Date('2026-11-29T05:00:00Z'))).toBe('2026-11-29');
});
