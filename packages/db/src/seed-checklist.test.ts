import { describe, expect, it } from 'vitest';
import { MODELO_C1_ID, codigoItem, gerarChecklistPadrao } from './seed-checklist';

describe('checklist padrão C1', () => {
  const c1 = gerarChecklistPadrao();

  it('é semanal e obrigatório', () => {
    expect(c1.checklistModelos).toHaveLength(1);
    expect(c1.checklistModelos[0]).toMatchObject({
      id: MODELO_C1_ID,
      categoria: 'obrigatorio',
      periodicidadeDias: 7,
    });
  });

  it('exige as 4 fotos externas e o painel (correção do cliente, 28/11)', () => {
    expect(c1.checklistFotosExigidas.map((f) => f.posicao)).toEqual([
      'frente',
      'lateral_direita',
      'lateral_esquerda',
      'traseira',
      'painel_hodometro',
    ]);
    expect(c1.checklistFotosExigidas.every((f) => f.obrigatoria)).toBe(true);
  });

  it('itens com código único e bloco existente', () => {
    const blocos = new Set(c1.checklistBlocos.map((b) => b.id));
    expect(c1.checklistItens.every((i) => blocos.has(i.blocoId))).toBe(true);
    const codigos = c1.checklistItens.map((i) => i.codigo);
    expect(new Set(codigos).size).toBe(codigos.length);
    expect(codigos).toContain('oleo_do_motor');
  });

  it('gera código sem acento', () => {
    expect(codigoItem('Líquido de arrefecimento')).toBe('liquido_de_arrefecimento');
    expect(codigoItem(' Ar-condicionado ')).toBe('ar_condicionado');
  });
});
