import { describe, expect, it } from 'vitest';
import { OPCOES_PAPEL, hrefLista, lerPagina } from './apresentacao';

describe('apresentação de usuários', () => {
  it('lista os 4 níveis com o rótulo de tela (#127)', () => {
    expect(OPCOES_PAPEL).toEqual([
      { valor: 'condutor', rotulo: 'Operacional' },
      { valor: 'gestor_filial', rotulo: 'Gestor de departamento' },
      { valor: 'gestao_frota', rotulo: 'Gestor de frota' },
      { valor: 'diretoria', rotulo: 'Diretoria' },
    ]);
  });
  it('monta o link da lista preservando a busca', () => {
    expect(hrefLista(undefined, 1)).toBe('/usuarios');
    expect(hrefLista('ana', 1)).toBe('/usuarios?busca=ana');
    expect(hrefLista('ana maria', 3)).toBe('/usuarios?busca=ana+maria&pagina=3');
  });
  it('lê a página da URL com segurança', () => {
    expect(lerPagina(undefined)).toBe(1);
    expect(lerPagina('0')).toBe(1);
    expect(lerPagina('x')).toBe(1);
    expect(lerPagina('1.5')).toBe(1);
    expect(lerPagina('4')).toBe(4);
  });
});
