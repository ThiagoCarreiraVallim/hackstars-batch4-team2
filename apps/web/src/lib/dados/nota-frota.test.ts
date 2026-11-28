import { describe, expect, it } from 'vitest';
import {
  COMPONENTES_NOTA,
  calcularNotaFrota,
  faixaNota,
  lerNotaFrota,
  notaFrotaRespostaSchema,
  obterNotaFrota,
  pontosTempoResposta,
  respostaNotaFrota,
} from './nota-frota';

describe('Nota da Frota', () => {
  it('pesos somam 1 e a nota é a média ponderada, limitada a 0-100', () => {
    expect(COMPONENTES_NOTA.reduce((s, c) => s + c.peso, 0)).toBeCloseTo(1, 10);
    const tudo = (v: number) => ({
      checklistsEmDia: v,
      chamadosNoPrazo: v,
      cadastrosCompletos: v,
      tempoResposta: v,
    });
    expect(calcularNotaFrota(tudo(100))).toBe(100);
    expect(calcularNotaFrota(tudo(0))).toBe(0);
    expect(calcularNotaFrota(tudo(150))).toBe(100);
    expect(
      calcularNotaFrota({
        checklistsEmDia: 80,
        chamadosNoPrazo: 90,
        cadastrosCompletos: 100,
        tempoResposta: 50,
      }),
    ).toBe(82); // 24 + 22,5 + 25 + 10 = 81,5
  });

  it('tempo de resposta: até 30 min vale 100, 4 h ou mais vale 0', () => {
    expect(pontosTempoResposta(10)).toBe(100);
    expect(pontosTempoResposta(30)).toBe(100);
    expect(pontosTempoResposta(135)).toBe(50);
    expect(pontosTempoResposta(240)).toBe(0);
    expect(pontosTempoResposta(500)).toBe(0);
  });

  it('faixas da nota', () => {
    expect(faixaNota(90)).toEqual({ tom: 'sucesso', rotulo: 'Boa' });
    expect(faixaNota(75).tom).toBe('atencao');
    expect(faixaNota(60).tom).toBe('critico');
  });

  it('resposta da API em snake_case vira ranking ordenado com os 4 componentes', async () => {
    const resposta = await respostaNotaFrota();
    expect(notaFrotaRespostaSchema.safeParse(resposta).success).toBe(true);
    expect(resposta.filiais[0]).toHaveProperty('checklists_em_dia_pct');
    const n = await obterNotaFrota();
    expect(n.periodo).toBe('11/2026');
    expect(n.ranking).toHaveLength(20);
    expect(n.ranking.map((f) => f.posicao)).toEqual(n.ranking.map((_, i) => i + 1));
    for (let i = 1; i < n.ranking.length; i++)
      expect(n.ranking[i]!.nota).toBeLessThanOrEqual(n.ranking[i - 1]!.nota);
    const f = n.ranking[0]!;
    expect(f.componentes.map((c) => c.id)).toEqual(COMPONENTES_NOTA.map((c) => c.id));
    expect(
      calcularNotaFrota(
        Object.fromEntries(f.componentes.map((c) => [c.id, c.pontos])) as Parameters<
          typeof calcularNotaFrota
        >[0],
      ),
    ).toBe(f.nota);
    expect(n.mediaGrupo).toBeGreaterThan(0);
  });

  it('recusa resposta fora do contrato', () => {
    expect(() => lerNotaFrota({ periodo: 'nov', filiais: [] })).toThrow();
  });
});
