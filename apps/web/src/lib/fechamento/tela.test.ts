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
  recortarFechamento,
} from './tela';

const AGORA = new Date('2026-11-28T12:00:00Z');
const dados = fechamentoSchema.parse(FECHAMENTO);

describe('fechamento: dados e filtros', () => {
  it('converte para camelCase com datas', () => {
    expect(dados.resumo.porSituacao).toMatchObject({ em_revisao: 1, assinado: 1 });
    expect(dados.filiais[2]).toMatchObject({ hashConfere: true, assinadoEm: expect.any(Date) });
  });

  it('mês padrão é o anterior; seletor com o atual e 6 anteriores', () => {
    expect(lerFiltros({}, AGORA)).toEqual({
      mes: '2026-10',
      selecionada: undefined,
      global: { empresas: [] },
    });
    expect(lerFiltros({ mes: '2026-08', selecionada: F1, filial_id: F2 }, AGORA)).toEqual({
      mes: '2026-08',
      selecionada: F1,
      global: { empresas: [], filialId: F2 },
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

  it('recorta pelo filtro global (unidade ou empresas) e refaz o resumo', () => {
    const E1 = 'ea000000-0000-4000-8000-000000000001';
    const E2 = 'ea000000-0000-4000-8000-000000000002';
    const unidades = [
      { id: F1, nome: 'Sinop', cidade: 'Sinop', codigo: null, empresaId: E1 },
      { id: F2, nome: 'Sorriso', cidade: 'Sorriso', codigo: null, empresaId: E1 },
      { id: F3, nome: 'Cuiabá', cidade: 'Cuiabá', codigo: null, empresaId: E2 },
    ];
    expect(recortarFechamento(dados, { empresas: [] }, unidades)).toBe(dados);
    const uma = recortarFechamento(dados, { empresas: [], filialId: F2 }, unidades);
    expect(uma.filiais.map((f) => f.filialId)).toEqual([F2]);
    expect(uma.resumo).toEqual({
      filiais: 1,
      porSituacao: { coletando: 0, em_revisao: 1, pronto: 0, assinado: 0, enviado: 0 },
      pendencias: 1,
      total: 1_000,
    });
    const daE1 = recortarFechamento(dados, { empresas: [E1] }, unidades);
    expect(daE1.filiais.map((f) => f.filialId)).toEqual([F1, F2]);
    expect(daE1.resumo).toMatchObject({ filiais: 2, pendencias: 1, total: 7_030 });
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
