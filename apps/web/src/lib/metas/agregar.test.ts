import { describe, expect, it } from 'vitest';
import { F_ALFA, F_BETA, RESULTADO } from './__fixtures__/respostas';
import {
  cardsPorDepartamento,
  resultadoPorFilial,
  serieMensal,
  tiposComGasto,
  varianteChecklist,
  varianteGasto,
} from './agregar';
import { resultadoSchema } from './api';

const linhas = resultadoSchema.parse(RESULTADO).linhas;

describe('agregações do resultado das metas', () => {
  it('série mensal em fração da meta (1 = 100 %)', () => {
    const s = serieMensal(linhas, ['2026-10', '2026-11']);
    expect(s.map((x) => x.mes)).toEqual(['out/26', 'nov/26']);
    // outubro: 810 / 900 L
    expect(s[0]).toMatchObject({ combustivel: 0.9, manutencao: 0.5, checklists: 1 });
    // novembro: (990 + 300 + 450) / (900 + 300 + 900) L = 83 %
    expect(s[1]!.combustivel).toBe(0.83);
    expect(s[1]!.gasolina).toBe(0.1);
    expect(s[1]!.checklists).toBe(0.75);
    // custo/km: (8500 + 3700) / 8000 km ÷ meta 1,10 = 139 %
    expect(s[1]!.custoKm).toBe(1.39);
  });

  it('por filial, da melhor para a pior (menor soma dos 3 %)', () => {
    const fs = resultadoPorFilial(linhas);
    expect(fs.map((f) => f.filialId)).toEqual([F_BETA, F_ALFA]);
    expect(fs[0]!.pct).toMatchObject({ combustivel: 50, manutencao: 25, checklists: 25 });
  });

  it('cards por departamento com as 3 linhas de meta', () => {
    const cards = cardsPorDepartamento(
      linhas.filter((l) => l.filialId === F_ALFA && l.mes === '2026-11'),
    );
    expect(cards.map((c) => c.departamento)).toEqual(['Comercial', 'Serviços']);
    const [comercial, servicos] = cards;
    expect(servicos!.linhas.map((l) => [l.rotulo, l.pct])).toEqual([
      ['Gasto com combustível', 110],
      ['Gasto com manutenção', 75],
      ['Custo por km rodado', 155],
    ]);
    expect(servicos!.linhas[0]!.detalhe).toBe('990 L de meta 900 L');
    expect(servicos!.linhas[1]!.detalhe).toBe('R$ 3.000,00 de meta R$ 4.000,00');
    expect(comercial!.linhas[2]).toMatchObject({ detalhe: 'sem km rodado no período', pct: null });
  });

  it('tipos com gasto e cores dos badges', () => {
    expect(tiposComGasto(linhas)).toEqual(['etanol', 'gasolina', 'diesel']);
    expect(varianteGasto(100)).toBe('ok');
    expect(varianteGasto(105)).toBe('atencao');
    expect(varianteGasto(106)).toBe('critico');
    expect(varianteGasto(null)).toBe('neutro');
    expect(varianteChecklist(90)).toBe('ok');
    expect(varianteChecklist(70)).toBe('atencao');
    expect(varianteChecklist(69)).toBe('critico');
    expect(varianteChecklist(null)).toBe('neutro');
  });
});
