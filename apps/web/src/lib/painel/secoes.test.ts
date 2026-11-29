import { describe, expect, it } from 'vitest';
import { ABAS_PAINEL, SECOES_PAINEL, ehAba, secoesVisiveis, type SecaoPainel } from './secoes';

describe('registro de seções do painel', () => {
  it('as 5 seções desta issue e o lugar da Economia de preço nas abas', () => {
    const ids = SECOES_PAINEL.map((s) => s.id);
    for (const id of ['total', 'combustivel', 'manutencao', 'locacao', 'bloqueios'])
      expect(ids).toContain(id);
    expect(ABAS_PAINEL.map((a) => a.rotulo)).toEqual([
      'Resumo',
      'Gasto',
      'Bloqueios',
      'Economia de preço',
    ]);
    expect(ehAba('economia')).toBe(true);
    expect(ehAba('xpto')).toBe(false);
  });

  it('ordem do gestor de filial (homeG) e da rede (homeN); empresas só para a rede', () => {
    const gasto = (s: SecaoPainel[]) => s.filter((x) => x.aba === 'gasto').map((x) => x.id);
    expect(gasto(secoesVisiveis(['gestor_filial'], true))).toEqual([
      'combustivel',
      'manutencao',
      'locacao',
      'total',
    ]);
    expect(gasto(secoesVisiveis(['gestao_frota'], false))).toEqual([
      'total',
      'combustivel',
      'manutencao',
      'locacao',
    ]);
    expect(secoesVisiveis(['gestor_filial'], true).map((s) => s.id)).not.toContain('empresas');
    expect(secoesVisiveis(['diretoria'], false).map((s) => s.id)).toContain('empresas');
  });

  it('seção nova de outra issue entra com uma linha e mantém a posição', () => {
    const extra: SecaoPainel = {
      id: 'metas',
      rotulo: 'Metas',
      aba: 'resumo',
      Componente: () => null,
    };
    const s = secoesVisiveis(['gestao_frota'], false, [...SECOES_PAINEL, extra]);
    expect(s.at(-1)!.id).toBe('metas');
  });
});
