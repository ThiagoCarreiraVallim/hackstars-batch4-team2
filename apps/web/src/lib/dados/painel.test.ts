import { describe, expect, it } from 'vitest';
import {
  compararOrcado,
  filtrosAlerta,
  obterAntesDepois,
  obterOrcadoRealizado,
  obterPainel,
  obterTelao,
} from './painel';

describe('painel (mock)', () => {
  it('soma do dinheiro na mesa bate com os itens (R$ 17.110,40)', async () => {
    const p = await obterPainel();
    expect(p.totalNaMesa).toBeCloseTo(17_110.4, 2);
    expect(p.totalVeiculos).toBe(130);
    expect(p.totalFiliais).toBe(20);
    expect(p.kpis).toHaveLength(5);
    expect(p.kpis.find((k) => k.rotulo === 'Bloqueados no Prime')?.valor).toBe('3');
    expect(p.excecoes[0]!.texto).toContain('QBX-4F21');
    expect(p.naMesa.every((i) => i.passos.length > 0 && i.fontes.length > 0)).toBe(true);
    expect(p.simulado).toBe(true);
    expect(p.excecoes.map((e) => e.rotulo)).toContain('Sugestão IA');
    expect(p.fontes.every((f) => /^\d+ de \d+$/.test(f.cobre))).toBe(true);
    expect(JSON.stringify(p)).not.toContain('55 L');
  });

  it('filtros de alerta com contagem', async () => {
    const p = await obterPainel();
    expect(filtrosAlerta(p.alertas).map((f) => `${f.rotulo} · ${f.total}`)).toEqual([
      'Todos · 5',
      'Mudo · 2',
      'Km · 2',
      'Arquivo · 1',
    ]);
  });

  it('telão e antes × depois', async () => {
    const t = await obterTelao();
    expect(t.antes.bloqueados - t.depois.bloqueados).toBe(1);
    expect(t.etapas).toHaveLength(4);
    expect(t.log).toHaveLength(t.etapas.length + 1);
    const ad = await obterAntesDepois();
    expect(ad.processos.map((x) => x.id)).toEqual(['fechamento', 'checklist', 'atendimento']);
    expect(ad.processo.id).toBe('fechamento');
    expect(ad.processo.hoje.passos.length).toBeGreaterThan(ad.processo.depois.passos.length);
    expect((await obterAntesDepois('checklist')).processo.rotulo).toBe('Checklist');
    expect((await obterAntesDepois('xpto')).processo.id).toBe('fechamento');
    expect(ad.indicadores).toHaveLength(5);
  });
});

describe('orçado × realizado', () => {
  it('desvio, % da meta e tom', () => {
    expect(compararOrcado(1000, 900)).toMatchObject({ desvio: -100, pctMeta: 0.9, tom: 'sucesso' });
    expect(compararOrcado(1000, 1040).tom).toBe('atencao');
    expect(compararOrcado(1000, 1100).tom).toBe('critico');
    expect(compararOrcado(0, 0).pctMeta).toBe(1);
    expect(compararOrcado(0, 10).tom).toBe('critico');
  });

  it('seis áreas do cliente, total bate com a soma, mês e ano', async () => {
    const m = await obterOrcadoRealizado('mes');
    expect(m.linhas.map((l) => l.area)).toEqual([
      'ADM',
      'Corporativo',
      'Negócios Digitais',
      'Máquinas',
      'Peças',
      'Serviços',
    ]);
    const soma = m.linhas.reduce((s, l) => s + l.combustivel.realizado, 0);
    expect(m.total.combustivel.realizado).toBe(soma);
    expect(m.total.geral.previsto).toBe(m.total.combustivel.previsto + m.total.locacao.previsto);
    const a = await obterOrcadoRealizado('ano');
    expect(a.rotuloPeriodo).toContain('jan');
    expect(a.total.geral.previsto).toBe(m.total.geral.previsto * 11);
    expect(typeof a.dentroDaMeta).toBe('boolean');
    expect(m.simulado).toBe(true);
  });
});
