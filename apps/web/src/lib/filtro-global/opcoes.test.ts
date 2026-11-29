import { describe, expect, it, vi } from 'vitest';
import type { OpcoesIndicadores } from '../indicadores/api';
import { AMAZ, GESTOR, OPCOES, OPERACAO, SORRISO } from './__fixtures__/opcoes';

vi.mock('../indicadores/cliente', () => ({ obterIndicadoresApi: () => ({}) }));
vi.mock('../departamentos/cliente', () => ({ carregarSetoresAtivos: vi.fn() }));
vi.mock('../escopo', () => ({ obterEscopo: vi.fn() }));
vi.mock('../sessao', () => ({ obterSessao: vi.fn() }));

const { carregarOpcoesFiltroGlobal, filtroGlobalDaPagina, montarOpcoesFiltroGlobal } =
  await import('./opcoes');

const API: OpcoesIndicadores = {
  empresas: [{ id: AMAZ, codigo: 'amazonia', nome: 'Amazônia' }],
  filiais: [
    {
      id: SORRISO,
      nome: 'Filial Sorriso',
      unidadePrime: 'AMAZ03 - Sorriso',
      cidade: 'Sorriso',
      empresaId: AMAZ,
    },
  ],
  departamentos: [
    { id: OPERACAO, codigo: 'OPE', nome: 'Operação' },
    { id: 'inativo', codigo: 'X', nome: 'Antigo' },
  ],
};

describe('opções do filtro global', () => {
  it('monta empresas, unidades com código e setores ativos', () => {
    const o = montarOpcoesFiltroGlobal({
      opcoes: API,
      ativos: [{ id: OPERACAO, nome: 'Operação' }],
      escopo: {},
      sessao: { papeis: ['gestao_frota'] },
    });
    expect(o).toEqual({
      empresas: [{ id: AMAZ, nome: 'Amazônia' }],
      unidades: [
        {
          id: SORRISO,
          nome: 'Filial Sorriso',
          cidade: 'Sorriso',
          codigo: 'AMAZ03',
          empresaId: AMAZ,
        },
      ],
      setores: [{ id: OPERACAO, nome: 'Operação' }],
      travado: false,
    });
    // sem a lista de ativos (API falhou), usa os setores de /indicadores/opcoes
    expect(
      montarOpcoesFiltroGlobal({ opcoes: API, ativos: [], escopo: {}, sessao: null }).setores,
    ).toHaveLength(2);
  });

  it('gestor de filial fica travado pelo papel ou pelo escopo (GET /me/escopo)', () => {
    const base = { opcoes: API, ativos: [] };
    expect(
      montarOpcoesFiltroGlobal({ ...base, escopo: {}, sessao: { papeis: ['gestor_filial'] } })
        .travado,
    ).toBe(true);
    expect(
      montarOpcoesFiltroGlobal({ ...base, escopo: { filialIds: [SORRISO] }, sessao: null }).travado,
    ).toBe(true);
    expect(
      montarOpcoesFiltroGlobal({
        ...base,
        escopo: {},
        sessao: { papeis: ['gestor_filial', 'gestao_frota'] },
      }).travado,
    ).toBe(false);
  });

  it('falha da API vira opções vazias, sem derrubar a casca', async () => {
    const falha = () => Promise.reject(new Error('fora'));
    const o = await carregarOpcoesFiltroGlobal({
      opcoes: falha,
      ativos: falha,
      escopo: falha,
      sessao: async () => ({ papeis: ['gestor_filial'] }),
    });
    expect(o).toEqual({ empresas: [], unidades: [], setores: [], travado: true });
    const tudoFalha = await carregarOpcoesFiltroGlobal({
      opcoes: falha,
      ativos: falha,
      escopo: falha,
      sessao: falha,
    });
    expect(tudoFalha.travado).toBe(false);
    const ok = await carregarOpcoesFiltroGlobal({
      opcoes: async () => API,
      ativos: async () => [],
      escopo: async () => ({}),
      sessao: async () => null,
    });
    expect(ok.unidades[0]?.codigo).toBe('AMAZ03');
  });

  it('filtro da página já ajustado à sessão', async () => {
    const busca = { empresa: AMAZ, filial_id: SORRISO, departamento: OPERACAO };
    expect((await filtroGlobalDaPagina(busca, async () => OPCOES)).filtro).toEqual({
      empresas: [AMAZ],
      filialId: SORRISO,
      departamento: OPERACAO,
    });
    expect((await filtroGlobalDaPagina(busca, async () => GESTOR)).filtro).toEqual({
      empresas: [],
      departamento: OPERACAO,
    });
  });
});
