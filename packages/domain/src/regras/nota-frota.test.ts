import { describe, expect, it } from 'vitest';
import {
  PESOS_NOTA_PADRAO,
  calcularNotaFrota,
  faixaDaNota,
  somarEntradasNota,
  type EntradaNota,
} from './nota-frota';

const entrada = (e: Partial<EntradaNota> = {}): EntradaNota => ({
  checklists: { emDia: 8, total: 10 },
  chamados: { noPrazo: 3, total: 4 },
  cadastros: { completos: 9, total: 10 },
  chamadosComResponsavel: { comResponsavel: 2, total: 4 },
  ...e,
});

describe('calcularNotaFrota', () => {
  it('pesos padrão 30/30/20/20', () => {
    expect(PESOS_NOTA_PADRAO).toEqual({
      checklists_em_dia: 30,
      chamados_no_prazo: 30,
      cadastros_completos: 20,
      chamados_com_responsavel: 20,
    });
    const n = calcularNotaFrota(entrada());
    // 0,8×30 + 0,75×30 + 0,9×20 + 0,5×20 = 24 + 22,5 + 18 + 10 = 74,5
    expect(n.nota).toBe(74.5);
    expect(n.faixa).toBe('atencao');
    expect(n.componentes.map((c) => [c.codigo, c.rotulo, c.valor, c.pontos])).toEqual([
      ['checklists_em_dia', 'Checklists em dia', 0.8, 24],
      ['chamados_no_prazo', 'Chamados no prazo', 0.75, 22.5],
      ['cadastros_completos', 'Cadastros completos', 0.9, 18],
      ['chamados_com_responsavel', 'Chamados com responsável', 0.5, 10],
    ]);
    expect(n.motivo).toBe(
      'Nota 74.5; ponto mais fraco: chamados com responsável (2 de 4 chamados).',
    );
  });

  it('componente sem dado sai e os pesos dos outros são redistribuídos', () => {
    const n = calcularNotaFrota(
      entrada({
        chamados: { noPrazo: 0, total: 0 },
        chamadosComResponsavel: { comResponsavel: 0, total: 0 },
      }),
    );
    // checklists 0,8 (30) e cadastros 0,9 (20): (24 + 18) / 50 × 100 = 84
    expect(n.nota).toBe(84);
    expect(n.componentes.find((c) => c.codigo === 'checklists_em_dia')!.pontos).toBe(48);
    expect(n.componentes.find((c) => c.codigo === 'chamados_no_prazo')).toMatchObject({
      valor: null,
      pontos: 0,
    });
    expect(n.motivo).toContain('Sem dado: chamados no prazo, chamados com responsável.');
  });

  it('peso zero sai da conta', () => {
    const n = calcularNotaFrota(entrada({ cadastros: { completos: 10, total: 10 } }), {
      checklists_em_dia: 0,
      chamados_no_prazo: 0,
      cadastros_completos: 1,
      chamados_com_responsavel: 0,
    });
    expect(n.nota).toBe(100);
    expect(n.faixa).toBe('boa');
  });

  it('sem nenhum dado; pesos inválidos', () => {
    const vazio = calcularNotaFrota({
      checklists: { emDia: 0, total: 0 },
      chamados: { noPrazo: 0, total: 0 },
      cadastros: { completos: 0, total: 0 },
      chamadosComResponsavel: { comResponsavel: 0, total: 0 },
    });
    expect(vazio).toMatchObject({ nota: null, faixa: 'sem_dados' });
    expect(() =>
      calcularNotaFrota(entrada(), { ...PESOS_NOTA_PADRAO, checklists_em_dia: -1 }),
    ).toThrow(RangeError);
  });

  it('faixas 85/65', () => {
    expect(faixaDaNota(85)).toBe('boa');
    expect(faixaDaNota(84.9)).toBe('atencao');
    expect(faixaDaNota(65)).toBe('atencao');
    expect(faixaDaNota(64.9)).toBe('critica');
    expect(faixaDaNota(null)).toBe('sem_dados');
  });

  it('soma entradas de várias filiais', () => {
    const s = somarEntradasNota([entrada(), entrada()]);
    expect(s.checklists).toEqual({ emDia: 16, total: 20 });
    expect(s.chamadosComResponsavel).toEqual({ comResponsavel: 4, total: 8 });
    expect(calcularNotaFrota(s).nota).toBe(74.5);
  });
});
