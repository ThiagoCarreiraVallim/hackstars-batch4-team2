import { describe, expect, it } from 'vitest';
import { sugestoesPorPapel, textoConsultando } from './sugestoes';

describe('sugestoesPorPapel', () => {
  it('cada papel do assistente tem quatro sugestões', () => {
    for (const p of ['gestor_filial', 'gestao_frota', 'diretoria'] as const)
      expect(sugestoesPorPapel([p])).toHaveLength(4);
    expect(sugestoesPorPapel(['gestor_filial'])).toContain('Nota da frota da minha filial');
    expect(sugestoesPorPapel(['gestao_frota'])).toContain('Gasto do mês por unidade');
  });

  it('com mais de um papel, vale o de maior alcance; sem papel do assistente, nada', () => {
    expect(sugestoesPorPapel(['gestor_filial', 'gestao_frota'])).toEqual(
      sugestoesPorPapel(['gestao_frota']),
    );
    expect(sugestoesPorPapel(['condutor'])).toEqual([]);
  });
});

describe('textoConsultando', () => {
  it('nome da ferramenta para pessoas', () => {
    expect(textoConsultando('gastos_por_periodo')).toBe('Consultando os gastos do período…');
    expect(textoConsultando('nova')).toBe('Consultando os dados da frota…');
    expect(textoConsultando(undefined)).toBe('Consultando os dados da frota…');
    expect(textoConsultando('montar_grafico')).toBe('Montando o gráfico…');
  });
});
