import { describe, expect, it, vi } from 'vitest';
import { ApiError, type IndicadoresApi } from '../metas/api';
import { F1, F2, F3, FECHAMENTO } from './__fixtures__/resposta';
import {
  carregarFechamento,
  fechamentoSchema,
  filialSelecionada,
  hashCurto,
  lerFiltros,
  mesesDoSeletor,
} from './tela';

const AGORA = new Date('2026-11-28T12:00:00Z');
const dados = fechamentoSchema.parse(FECHAMENTO);

describe('fechamento: dados e filtros', () => {
  it('converte para camelCase com datas', () => {
    expect(dados.resumo.porSituacao).toMatchObject({ em_revisao: 1, assinado: 1 });
    expect(dados.filiais[2]).toMatchObject({ hashConfere: true, assinadoEm: expect.any(Date) });
  });

  it('mês padrão é o anterior; seletor com o atual e 6 anteriores', () => {
    expect(lerFiltros({}, AGORA)).toEqual({ mes: '2026-10', filial: undefined });
    expect(lerFiltros({ mes: '2026-08', filial: F1 }, AGORA)).toEqual({
      mes: '2026-08',
      filial: F1,
    });
    expect(lerFiltros({ mes: 'x' }, AGORA).mes).toBe('2026-10');
    const meses = mesesDoSeletor(AGORA);
    expect(meses).toHaveLength(7);
    expect(meses.slice(0, 2)).toEqual(['2026-11', '2026-10']);
  });

  it('filial escolhida; sem escolha, a primeira em revisão, depois a pronta', () => {
    expect(filialSelecionada(dados.filiais, F3)?.filialId).toBe(F3);
    expect(filialSelecionada(dados.filiais, undefined)?.filialId).toBe(F2);
    const semRevisao = dados.filiais.filter((f) => f.situacao !== 'em_revisao');
    expect(filialSelecionada(semRevisao, 'nao-existe')?.filialId).toBe(F1);
    expect(filialSelecionada([dados.filiais[2]!], undefined)?.filialId).toBe(F3);
    expect(filialSelecionada([], undefined)).toBeNull();
    expect(hashCurto('a'.repeat(20) + 'bcdefg')).toBe('aaaaaa…bcdefg');
  });

  it('carrega o mês e trata erro', async () => {
    const get = vi.fn().mockResolvedValue(dados);
    const api = { get } as unknown as IndicadoresApi;
    expect((await carregarFechamento(api, { mes: '2026-10' })).ok).toBe(true);
    expect(get).toHaveBeenCalledWith('/fechamentos', expect.anything(), { mes: '2026-10' });
    get.mockRejectedValueOnce(new ApiError(403, 'Sem acesso.'));
    expect(await carregarFechamento(api, { mes: '2026-10' })).toEqual({
      ok: false,
      erro: 'Sem acesso.',
    });
    get.mockRejectedValueOnce(new Error('x'));
    expect(await carregarFechamento(api, { mes: '2026-10' })).toMatchObject({ ok: false });
  });
});
