import { describe, expect, it } from 'vitest';
import {
  PERIODOS,
  lerAba,
  lerPeriodo,
  obterRelatorio,
  ruido,
  tomChecklist,
  tomMeta,
} from './relatorios';

describe('relatórios (mock)', () => {
  it('é determinístico', async () => {
    expect(await obterRelatorio('mes')).toEqual(await obterRelatorio('mes'));
    expect(ruido('a')).toBe(ruido('a'));
  });
  it('total é a soma das filiais e as categorias fecham', async () => {
    const r = await obterRelatorio('semana');
    expect(r.linhas.length).toBeGreaterThan(1);
    expect(r.total.gasto).toBe(r.linhas.reduce((t, l) => t + l.gasto, 0));
    expect(r.total.gasto).toBe(r.total.combustivel + r.total.manutencao + r.total.locacao);
    expect(r.simulado).toBe(true);
  });
  it('período maior gasta mais; a série tem 6 pontos', async () => {
    const [sem, ano] = [await obterRelatorio('semana'), await obterRelatorio('ano')];
    expect(ano.total.gasto).toBeGreaterThan(sem.total.gasto);
    expect(ano.serie).toHaveLength(6);
    expect(PERIODOS.map((p) => p.id)).toContain('semana');
  });
  it('filtra por filial e ignora filial desconhecida', async () => {
    const todas = await obterRelatorio('mes');
    const cidade = todas.filiaisDisponiveis[0]!;
    const uma = await obterRelatorio('mes', cidade);
    expect(uma.linhas).toHaveLength(1);
    expect(uma.bloqueios.every((b) => b.filial === cidade)).toBe(true);
    expect((await obterRelatorio('mes', 'Inexistente')).linhas).toHaveLength(todas.linhas.length);
  });
  it('bloqueios: motivos somam o total e abertos não têm liberação', async () => {
    const r = await obterRelatorio('trimestre');
    expect(r.motivosBloqueio.reduce((t, m) => t + m.total, 0)).toBe(r.bloqueios.length);
    expect(r.bloqueios.filter((b) => !b.liberadoEm).every((b) => b.horas >= 0)).toBe(true);
  });
  it('lê aba e período com padrão seguro; define tons', () => {
    expect(lerAba('x')).toBe('gastos');
    expect(lerAba('metas')).toBe('metas');
    expect(lerPeriodo(undefined)).toBe('mes');
    expect(lerPeriodo('ano')).toBe('ano');
    expect([tomMeta(0.9), tomMeta(1.05), tomMeta(1.3)]).toEqual(['sucesso', 'atencao', 'critico']);
    expect([tomChecklist(0.95), tomChecklist(0.85), tomChecklist(0.5)]).toEqual([
      'sucesso',
      'atencao',
      'critico',
    ]);
  });
});
