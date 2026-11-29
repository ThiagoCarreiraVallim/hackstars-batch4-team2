import { describe, expect, it } from 'vitest';
import { indicadores } from './__fixtures__/indicadores';
import { RODAPE, linhasAntesDepois, seloSituacao, semVeiculos } from './linhas';

describe('linhas do antes × depois', () => {
  it('três medidas da API e três metas fixas, na ordem da tela', () => {
    const linhas = linhasAntesDepois(indicadores());
    expect(linhas.map((l) => [l.indicador, l.depois, l.situacao])).toEqual([
      ['Tempo para fechar o mês', 'meta: cerca de 10 min', 'meta'],
      ['Veículos com checklist em dia', '112 de 137 hoje', 'medido'],
      ['Chamados com responsável', '75%', 'medido'],
      ['Chamados no prazo', '83%', 'medido'],
      ['Tempo entre ocorrência e registro', 'minutos', 'meta'],
      ['Dados sem digitação', 'WhatsApp e checklist registram direto', 'meta'],
    ]);
    expect(linhas[0]!.antes).toBe('2 h a 2 dias');
    expect(RODAPE).toContain('piloto de 30 dias');
  });

  it('sem chamados no período e sem veículos', () => {
    const vazio = indicadores({
      checklists_em_dia: { em_dia: 0, total: 0, pct: null },
      chamados_com_responsavel: { com_responsavel: 0, total: 0, pct: null },
    } as never);
    expect(linhasAntesDepois(vazio)[2]!.depois).toBe('sem chamados no período');
    expect(semVeiculos(vazio)).toBe(true);
    expect(semVeiculos(indicadores())).toBe(false);
  });

  it('selo: Meta, Medido e Medido, simulado', () => {
    expect(seloSituacao('meta', true)).toEqual({ texto: 'Meta', variante: 'atencao' });
    expect(seloSituacao('medido', false)).toEqual({ texto: 'Medido', variante: 'ok' });
    expect(seloSituacao('medido', true)).toEqual({ texto: 'Medido, simulado', variante: 'ok' });
  });
});
