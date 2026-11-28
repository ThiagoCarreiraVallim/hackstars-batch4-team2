import { describe, expect, it } from 'vitest';
import { obterAntesDepois, obterPainel, obterTelao } from './painel';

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
  });

  it('telão e antes × depois', async () => {
    const t = await obterTelao();
    expect(t.antes.bloqueados - t.depois.bloqueados).toBe(1);
    expect(t.etapas).toHaveLength(4);
    expect((await obterAntesDepois()).length).toBeGreaterThan(3);
  });
});
