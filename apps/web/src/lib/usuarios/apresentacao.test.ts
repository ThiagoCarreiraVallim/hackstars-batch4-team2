import { describe, expect, it } from 'vitest';
import { OPCOES_PAPEL, hrefLista, lerPagina } from './apresentacao';

describe('apresentação de usuários', () => {
  it('lista os 7 perfis com rótulo em pt-BR', () => {
    expect(OPCOES_PAPEL).toHaveLength(7);
    expect(OPCOES_PAPEL[0]).toEqual({ valor: 'condutor', rotulo: 'Condutor' });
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
