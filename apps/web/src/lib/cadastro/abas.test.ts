import { describe, expect, it } from 'vitest';
import { sessaoSimulada } from '../sessao';
import { ABAS_CADASTRO, abaAtiva, abasVisiveis, hrefAba, lerPagina, podeCadastrar } from './abas';

const ids = (papel: string) => abasVisiveis(sessaoSimulada(papel, {})).map((a) => a.id);

describe('abas do /cadastro', () => {
  it('só o gestor de frota cadastra (#127): os outros níveis não veem aba nenhuma', () => {
    expect(ids('gestao_frota')).toEqual(ABAS_CADASTRO.map((a) => a.id));
    expect(ids('gestor_filial')).toEqual([]);
    expect(ids('diretoria')).toEqual([]);
    expect(ids('condutor')).toEqual([]);
    expect(podeCadastrar(null)).toBe(false);
  });

  it('Filiais e Postos e preços só com o papel gestao_frota, mesmo com o escopo', () => {
    expect(ids('gestao_frota')).toEqual(['novo', 'pessoas', 'veiculos', 'filiais', 'postos']);
    const soEscopo = {
      ...sessaoSimulada('gestor_filial', {}),
      scopes: ['veiculos:editar' as const],
    };
    expect(abasVisiveis(soEscopo).map((a) => a.id)).toEqual(['novo', 'pessoas', 'veiculos']);
  });

  it('aba pedida só se visível', () => {
    const visiveis = abasVisiveis(sessaoSimulada('gestor_filial', {}));
    expect(abaAtiva('pessoas', visiveis)).toBe('novo');
    expect(visiveis).toEqual([]);
    expect(abaAtiva('veiculos', abasVisiveis(sessaoSimulada('gestao_frota', {})))).toBe('veiculos');
    expect(abaAtiva(undefined, [])).toBe('novo');
  });

  it('página e links', () => {
    expect(lerPagina('3')).toBe(3);
    expect(lerPagina('0')).toBe(1);
    expect(lerPagina(undefined)).toBe(1);
    expect(hrefAba('pessoas', { busca: 'jo', pendencia: undefined, pagina: 2 })).toBe(
      '/cadastro?aba=pessoas&busca=jo&pagina=2',
    );
  });
});
