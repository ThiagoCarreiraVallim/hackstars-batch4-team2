import { describe, expect, it, vi } from 'vitest';
import {
  COMPONENTES_NOTA,
  calcularNotaFrota,
  faixaNota,
  lerNotaFrota,
  notaFrotaRespostaSchema,
  obterNotaFrota,
  respostaNotaFrota,
} from './nota-frota';

vi.mock('../metas/cliente', () => ({
  obterIndicadoresApi: () => ({
    get: vi.fn().mockRejectedValue(new Error('API fora do ar')),
  }),
}));

describe('Nota da Frota (painel)', () => {
  it('pesos 30/30/20/20 somam 1 e a nota é a média ponderada, limitada a 0-100', () => {
    expect(COMPONENTES_NOTA.map((c) => c.peso)).toEqual([0.3, 0.3, 0.2, 0.2]);
    expect(COMPONENTES_NOTA.map((c) => c.rotulo)).toContain('Chamados com responsável');
    const tudo = (v: number) => ({
      checklistsEmDia: v,
      chamadosNoPrazo: v,
      cadastrosCompletos: v,
      chamadosComResponsavel: v,
    });
    expect(calcularNotaFrota(tudo(100))).toBe(100);
    expect(calcularNotaFrota(tudo(0))).toBe(0);
    expect(calcularNotaFrota(tudo(150))).toBe(100);
    expect(
      calcularNotaFrota({
        checklistsEmDia: 80,
        chamadosNoPrazo: 90,
        cadastrosCompletos: 100,
        chamadosComResponsavel: 50,
      }),
    ).toBe(81); // 24 + 27 + 20 + 10
  });

  it('faixas 85/65', () => {
    expect(faixaNota(85)).toEqual({ tom: 'sucesso', rotulo: 'Boa' });
    expect(faixaNota(84).tom).toBe('atencao');
    expect(faixaNota(65).tom).toBe('atencao');
    expect(faixaNota(64).tom).toBe('critico');
  });

  it('resposta da API vira ranking ordenado com os 4 componentes e a variação', async () => {
    const resposta = await respostaNotaFrota();
    expect(notaFrotaRespostaSchema.safeParse(resposta).success).toBe(true);
    const n = lerNotaFrota(resposta, await respostaNotaFrota('2026-10', 1));
    expect(n.periodo).toBe('11/2026');
    expect(n.ranking).toHaveLength(20);
    expect(n.ranking.map((f) => f.posicao)).toEqual(n.ranking.map((_, i) => i + 1));
    for (let i = 1; i < n.ranking.length; i++)
      expect(n.ranking[i]!.nota).toBeLessThanOrEqual(n.ranking[i - 1]!.nota);
    const f = n.ranking[0]!;
    expect(f.componentes.map((c) => c.id)).toEqual(COMPONENTES_NOTA.map((c) => c.id));
    expect(['amazonia', 'araguaia', 'tratormaq']).toContain(f.empresa);
    expect(n.ranking.some((x) => x.variacao !== 0)).toBe(true);
    expect(n.mediaGrupo).toBeGreaterThan(0);
  });

  it('componente sem dado vale 0 pontos; empresa desconhecida fica com o nome', () => {
    const n = lerNotaFrota({
      periodo: { de: '2026-11', ate: '2026-11' },
      pesos: {},
      geral: { nota: 50, faixa: 'critica', componentes: [], motivo: '' },
      itens: [
        {
          chave: 'f1',
          rotulo: 'Alfa',
          empresa: 'Outra',
          nota: 50,
          faixa: 'critica',
          componentes: [],
          motivo: '',
        },
        {
          chave: 'f2',
          rotulo: 'Beta',
          empresa: null,
          nota: null,
          faixa: 'sem_dados',
          componentes: [],
          motivo: '',
        },
      ],
    });
    expect(n.ranking).toHaveLength(1);
    expect(n.ranking[0]).toMatchObject({ empresa: 'Outra', variacao: 0 });
    expect(n.ranking[0]!.componentes[0]).toMatchObject({
      pontos: 0,
      detalhe: 'sem dado no período',
    });
  });

  it('sem API_URL ou com a API fora do ar, usa a resposta simulada', async () => {
    const semApi = await obterNotaFrota({});
    expect(semApi.simulado).toBe(true);
    expect(semApi.ranking).toHaveLength(20);
    const fora = await obterNotaFrota({ API_URL: 'http://api.invalida' });
    expect(fora.simulado).toBe(true);
  });

  it('recusa resposta fora do contrato', () => {
    expect(() => lerNotaFrota({ periodo: 'nov', filiais: [] })).toThrow();
  });
});
