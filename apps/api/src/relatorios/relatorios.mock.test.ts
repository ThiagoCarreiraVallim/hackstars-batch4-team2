import { describe, expect, it } from 'vitest';
import {
  FILIAIS,
  gerarBloqueios,
  gerarLinhas,
  gerarSerie,
  ruido,
  somar,
  tomMeta,
} from './relatorios.mock';

describe('gerador de relatórios fictícios', () => {
  it('é determinístico e cobre as 20 filiais', () => {
    expect(gerarLinhas('mes')).toEqual(gerarLinhas('mes'));
    expect(gerarLinhas('mes')).toHaveLength(FILIAIS.length);
    expect(ruido('x')).toBe(ruido('x'));
  });
  it('total fecha com as linhas e a série fecha com o total (±6 de arredondamento)', () => {
    const linhas = gerarLinhas('trimestre');
    const t = somar(linhas);
    expect(t.gasto).toBe(t.combustivel + t.manutencao + t.locacao);
    const serie = gerarSerie(t, 'trimestre');
    expect(serie).toHaveLength(6);
    const comb = serie.reduce((s, p) => s + p.combustivel, 0);
    expect(Math.abs(comb - t.combustivel)).toBeLessThanOrEqual(6);
  });
  it('período maior gasta mais', () => {
    expect(somar(gerarLinhas('ano')).gasto).toBeGreaterThan(somar(gerarLinhas('semana')).gasto);
  });
  it('bloqueios: abertos não têm liberação e placas têm 7 caracteres', () => {
    const b = gerarBloqueios(gerarLinhas('semestre'), 'semestre');
    expect(b.length).toBeGreaterThan(0);
    expect(b.every((x) => x.placa.length === 7 && x.horas >= 0)).toBe(true);
    expect(b.filter((x) => !x.liberadoEm).length).toBeLessThan(b.length);
  });
  it('tom da meta', () => {
    expect([tomMeta(0.9), tomMeta(1.05), tomMeta(1.2)]).toEqual(['sucesso', 'atencao', 'critico']);
  });
});
