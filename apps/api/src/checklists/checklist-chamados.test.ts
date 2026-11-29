import { describe, expect, it } from 'vitest';
import { chamadosDasRespostas, fotoDoChamado, simOuNao } from './checklist-chamados';
import { PERGUNTAS_FALSAS as PERGUNTAS } from '../__fixtures__/checklist-modelos';

describe('chamadosDasRespostas', () => {
  it('abre chamado só quando a resposta é o problema', () => {
    expect(
      chamadosDasRespostas({ perguntas: PERGUNTAS }, [
        { item: 'barulho_defeito', valor: 'nao' },
        { item: 'luz_alerta', valor: 'sim' },
        { item: 'pneus_bom_estado', valor: 'nao' },
        { item: 'so_registro', valor: 'sim' },
      ]),
    ).toEqual([
      { categoria: 'Luz de alerta', descricao: 'Luz de alerta acesa no painel. Resposta: Sim.' },
      { categoria: 'Pneu', descricao: 'Pneus em bom estado. Resposta: Não.' },
    ]);
  });

  it('sem resposta ou resposta estranha não abre nada', () => {
    expect(
      chamadosDasRespostas({ perguntas: PERGUNTAS }, [{ item: 'luz_alerta', valor: 'talvez' }]),
    ).toEqual([]);
  });

  it('aceita boolean e Sim/Não com acento', () => {
    expect(simOuNao(true)).toBe('sim');
    expect(simOuNao(false)).toBe('nao');
    expect(simOuNao('Não')).toBe('nao');
    expect(simOuNao(' SIM ')).toBe('sim');
    expect(simOuNao(3)).toBeNull();
  });
});

describe('fotoDoChamado', () => {
  const fotos = [
    { posicao: 'frente' },
    { posicao: 'lateral_direita' },
    { posicao: 'painel_hodometro' },
  ];
  it('escolhe a posição mais relevante da categoria', () => {
    expect(fotoDoChamado('Lataria', fotos)?.posicao).toBe('lateral_direita');
    expect(fotoDoChamado('Luz de alerta', fotos)?.posicao).toBe('painel_hodometro');
    expect(fotoDoChamado('Pneu', fotos)?.posicao).toBe('frente');
    expect(fotoDoChamado('Motor', fotos)).toBeNull();
  });
});
