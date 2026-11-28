import { describe, expect, it } from 'vitest';
import { obterNotaFrota } from './nota-frota';
import { listarChamados } from './operacao';
import {
  VISOES_PAINEL,
  lerPainelVisao,
  lerVisao,
  obterPainelVisao,
  painelVisaoRespostaSchema,
  respostaPainelVisao,
} from './painel-visoes';

describe('painel em três visões (mock)', () => {
  it('lê a visão da URL e cai na operacional', () => {
    expect(VISOES_PAINEL.map((v) => v.id)).toEqual(['operacional', 'estrategica', 'diretoria']);
    expect(lerVisao('diretoria')).toBe('diretoria');
    expect(lerVisao('xpto')).toBe('operacional');
    expect(lerVisao(undefined)).toBe('operacional');
  });

  it('cada visão responde no contrato snake_case', async () => {
    for (const { id } of VISOES_PAINEL) {
      const r = await respostaPainelVisao(id);
      expect(painelVisaoRespostaSchema.safeParse(r).success, id).toBe(true);
      expect(r).toHaveProperty('atualizado_em');
      expect(r.kpis.length, id).toBeGreaterThanOrEqual(4);
    }
  });

  it('operacional: chamados abertos e no prazo batem com o quadro', async () => {
    const p = await obterPainelVisao('operacional');
    const abertos = (await listarChamados()).filter((c) => c.coluna !== 'resolvido');
    const k = p.kpis.find((x) => x.id === 'chamados_abertos')!;
    expect(k.valor).toBe(String(abertos.length));
    expect(k.detalhe).toContain(`${abertos.filter((c) => c.slaRestante >= 0).length} no prazo`);
    expect(p.kpis.map((x) => x.id)).toEqual(
      expect.arrayContaining(['excecoes', 'checklists_atrasados', 'bloqueios']),
    );
  });

  it('estratégica: consumo, custo por km, orçado × realizado e desvios', async () => {
    const p = await obterPainelVisao('estrategica');
    expect(p.kpis.map((k) => k.id)).toEqual(['consumo', 'custo_km', 'orcado_realizado', 'desvios']);
    expect(p.desvios.length).toBeGreaterThan(0);
    expect(p.desvios[0]).toHaveProperty('desvioPct');
    expect(p.desvios.every((d) => d.desvioPct > 10)).toBe(true);
  });

  it('diretoria: poucos números por empresa e a nota do grupo', async () => {
    const p = await obterPainelVisao('diretoria');
    const nota = await obterNotaFrota();
    expect(p.kpis.find((k) => k.id === 'nota_frota')?.valor).toBe(String(nota.mediaGrupo));
    expect(p.empresas).toHaveLength(3);
    expect(p.empresas.reduce((s, e) => s + e.filiais, 0)).toBe(20);
    expect(p.empresas.reduce((s, e) => s + e.veiculos, 0)).toBe(130);
    expect(p.empresas[0]).toHaveProperty('custoMes');
  });

  it('recusa resposta fora do contrato', () => {
    expect(() => lerPainelVisao({ visao: 'outra', kpis: [] })).toThrow();
  });
});
