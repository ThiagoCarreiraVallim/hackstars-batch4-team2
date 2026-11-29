import { describe, expect, it } from 'vitest';
import { F_BETA, RANKING, fetchFalso } from '../metas/__fixtures__/respostas';
import { IndicadoresApi } from '../metas/api';
import { rankingSchema, resumoSchema } from './api';
import { carregarRanking, carregarResumo, melhoresEPiores } from './tela';

const AGORA = new Date('2026-11-28T15:00:00Z');
const api = (falhar?: string) => {
  const f = fetchFalso(falhar);
  return {
    api: new IndicadoresApi('http://api', async () => undefined, f.http),
    chamadas: f.chamadas,
  };
};

describe('telas da diretoria', () => {
  it('resumo em camelCase, sem filtro de departamento', async () => {
    const { api: a, chamadas } = api();
    const t = await carregarResumo(a, { periodo: 'mes', departamento: F_BETA }, AGORA);
    if (!t.ok) throw new Error(t.erro);
    expect(t.resumo).toMatchObject({ gastoTotal: 15800, notaMedia: 70, filiais: 2 });
    expect(t.resumo.ondeEconomizar[0]).toMatchObject({ filialId: F_BETA, combustivelPct: 112 });
    expect(t.resumo.porEmpresa[0]!.excessoMetaReais).toBe(-7628.62);
    expect(chamadas.find((c) => c.startsWith('/diretoria/resumo'))).toBe(
      '/diretoria/resumo?de=2026-11&ate=2026-11',
    );
  });

  it('403 da API (gestor de filial) vira a mensagem na tela', async () => {
    const t = await carregarResumo(api('/diretoria/resumo').api, {}, AGORA);
    expect(t).toEqual({ ok: false, erro: 'Seu perfil não vê a visão da diretoria.' });
    expect((await carregarRanking(api('/diretoria/ranking').api, {}, AGORA)).ok).toBe(false);
  });

  it('ranking e o gráfico das 3 melhores e 3 piores', async () => {
    const t = await carregarRanking(api().api, {}, AGORA);
    if (!t.ok) throw new Error(t.erro);
    expect(t.ranking.diferencaMelhorPior).toBe(40);
    expect(melhoresEPiores(t.ranking)).toEqual([
      { filial: '1º Alfa', nota: 90, excesso: -1928.62 },
      { filial: '2º Beta', nota: 50, excesso: 8400 },
    ]);
    const muitas = rankingSchema.parse({
      itens: Array.from({ length: 8 }, (_, i) => ({
        ...RANKING.itens[0],
        posicao: i + 1,
        filial_id: `f${i}`,
      })),
      diferenca_melhor_pior: 0,
    });
    expect(melhoresEPiores(muitas).map((f) => f.filial.split('º')[0])).toEqual([
      '1',
      '2',
      '3',
      '6',
      '7',
      '8',
    ]);
    expect(resumoSchema.safeParse({}).success).toBe(false);
  });
});
