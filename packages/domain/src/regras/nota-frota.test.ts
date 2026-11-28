import { describe, expect, it } from 'vitest';
import { calcularNotaFrota, faixaDaNota, type EntradaNota } from './nota-frota';

const entrada = (e: Partial<EntradaNota> = {}): EntradaNota => ({
  checklists: { emDia: 8, total: 10 },
  chamados: { noPrazo: 3, total: 4 },
  cadastros: { completos: 9, total: 10 },
  tempoResposta: { horasMedias: 48, slaMedioHoras: 24 },
  ...e,
});

describe('calcularNotaFrota', () => {
  it('pesos padrão de 25 % cada', () => {
    const n = calcularNotaFrota(entrada());
    // (0,8 + 0,75 + 0,9 + 0,5) × 25 = 73,75 → 73,8
    expect(n.nota).toBe(73.8);
    expect(n.faixa).toBe('atencao');
    expect(n.componentes.map((c) => [c.codigo, c.valor, c.pontos])).toEqual([
      ['checklists_em_dia', 0.8, 20],
      ['chamados_no_prazo', 0.75, 18.75],
      ['cadastros_completos', 0.9, 22.5],
      ['tempo_resposta', 0.5, 12.5],
    ]);
    expect(n.motivo).toBe(
      'Nota 73.8; ponto mais fraco: tempo de resposta (48 h em média para SLA de 24 h).',
    );
  });

  it('pesos configuráveis e componente sem dado redistribui', () => {
    const n = calcularNotaFrota(
      entrada({
        chamados: { noPrazo: 0, total: 0 },
        tempoResposta: { horasMedias: null, slaMedioHoras: null },
      }),
      { checklists_em_dia: 50, chamados_no_prazo: 20, cadastros_completos: 50, tempo_resposta: 10 },
    );
    // só checklists (0,8) e cadastros (0,9), 50/50
    expect(n.nota).toBe(85);
    expect(n.faixa).toBe('boa');
    expect(n.motivo).toContain('Sem dado: chamados no prazo, tempo de resposta.');
  });

  it('resposta mais rápida que o SLA vale 1; peso zero sai da conta', () => {
    const n = calcularNotaFrota(entrada({ tempoResposta: { horasMedias: 0, slaMedioHoras: 24 } }), {
      checklists_em_dia: 0,
      chamados_no_prazo: 0,
      cadastros_completos: 0,
      tempo_resposta: 1,
    });
    expect(n.nota).toBe(100);
  });

  it('sem nenhum dado; pesos inválidos', () => {
    const vazio = calcularNotaFrota({
      checklists: { emDia: 0, total: 0 },
      chamados: { noPrazo: 0, total: 0 },
      cadastros: { completos: 0, total: 0 },
      tempoResposta: { horasMedias: 5, slaMedioHoras: 0 },
    });
    expect(vazio).toMatchObject({ nota: null, faixa: 'sem_dados' });
    expect(() =>
      calcularNotaFrota(entrada(), {
        checklists_em_dia: -1,
        chamados_no_prazo: 25,
        cadastros_completos: 25,
        tempo_resposta: 25,
      }),
    ).toThrow(RangeError);
  });

  it('faixas', () => {
    expect(faixaDaNota(80)).toBe('boa');
    expect(faixaDaNota(59.9)).toBe('critica');
    expect(faixaDaNota(null)).toBe('sem_dados');
  });
});
