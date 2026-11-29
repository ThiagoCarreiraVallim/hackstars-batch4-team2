import { describe, expect, it } from 'vitest';
import {
  BARS,
  FILE,
  LIST,
  METRIC,
  UUID_EMPRESA,
  UUID_FILIAL,
  UUID_SETOR,
  UUID_VEICULO,
  evento,
} from './__fixtures__/chat';
import {
  NOMES_VAZIOS,
  areaDaChamada,
  destinoDoArtefato,
  linkDoItem,
  recorteDoArtefato,
  rotaPermitida,
} from './destino';

const TUDO = [
  '/painel',
  '/gastos/total',
  '/bloqueios',
  '/metas',
  '/veiculos',
  '/precos-rede',
  '/fechamento',
];

const chamada = (nome: string, args: Record<string, unknown> = {}) => ({ id: 'c', nome, args });

describe('recorteDoArtefato', () => {
  const nomes = {
    empresas: { [UUID_EMPRESA]: 'Amazônia Máquinas' },
    unidades: { [UUID_FILIAL]: 'AM Sinop' },
    setores: { [UUID_SETOR]: 'Serviços' },
  };

  it('período do artefato e nomes da área pedida', () => {
    const c = chamada('gastos_por_periodo', {
      empresa_id: UUID_EMPRESA,
      filial_id: UUID_FILIAL,
      departamento_id: UUID_SETOR,
    });
    expect(recorteDoArtefato(evento(METRIC), c, nomes)).toEqual({
      periodo: 'out/2026',
      empresa: 'Amazônia Máquinas',
      unidade: 'AM Sinop',
      setor: 'Serviços',
    });
  });

  it('sem período no artefato, usa o de/ate da chamada; nome desconhecido, genérico', () => {
    const semPeriodo = { ...evento(BARS), period: undefined };
    const c = chamada('gastos_por_periodo', {
      de: '2026-08',
      ate: '2026-10',
      filialId: UUID_FILIAL,
    });
    expect(recorteDoArtefato(semPeriodo, c, NOMES_VAZIOS)).toEqual({
      periodo: 'ago/2026 a out/2026',
      unidade: 'Unidade escolhida',
    });
    expect(recorteDoArtefato(semPeriodo, undefined, NOMES_VAZIOS)).toEqual({ periodo: null });
  });

  it('área com id que não é UUID é ignorada', () => {
    expect(areaDaChamada(chamada('x', { filial_id: 'Sinop', empresa_id: 1 }))).toEqual({
      empresas: [],
    });
  });
});

describe('destinoDoArtefato', () => {
  it('leva à tela da ferramenta com o período e o filtro global na URL', () => {
    const c = chamada('gastos_por_periodo', {
      filial_id: UUID_FILIAL,
      departamento_id: UUID_SETOR,
    });
    expect(destinoDoArtefato(evento(METRIC), c, TUDO)).toBe(
      `/gastos/total?de=2026-10&ate=2026-10&filial_id=${UUID_FILIAL}&departamento=${UUID_SETOR}`,
    );
  });

  it('telas por mês usam ?mes; sem filtro global na tela, só o período', () => {
    expect(destinoDoArtefato(evento(METRIC), chamada('metas_status'), TUDO)).toBe(
      '/metas?mes=2026-10',
    );
    expect(
      destinoDoArtefato(evento(METRIC), chamada('precos_rede', { filial_id: UUID_FILIAL }), TUDO),
    ).toBe('/precos-rede');
  });

  it('ficha do veículo abre a ficha; sem ferramenta conhecida, o painel', () => {
    expect(destinoDoArtefato(evento(LIST), chamada('ficha_veiculo'), TUDO)).toBe(
      `/veiculos/${UUID_VEICULO}`,
    );
    expect(destinoDoArtefato(evento(METRIC), undefined, TUDO)).toBe(
      '/painel?de=2026-10&ate=2026-10',
    );
    expect(destinoDoArtefato(evento(BARS), chamada('nova_ferramenta'), TUDO)).toBe(
      '/painel?de=2026-10&ate=2026-10',
    );
  });

  it('sem tela equivalente ou fora do menu da pessoa: sem botão', () => {
    expect(destinoDoArtefato(evento(FILE), undefined, TUDO)).toBeNull();
    expect(destinoDoArtefato(evento(LIST), chamada('opcoes_filtro'), TUDO)).toBeNull();
    expect(destinoDoArtefato(evento(METRIC), chamada('ranking_filiais'), TUDO)).toBeNull();
    expect(destinoDoArtefato(evento(METRIC), undefined, [])).toBeNull();
  });
});

describe('rotaPermitida e linkDoItem', () => {
  it('prefixo do menu vale para o detalhe', () => {
    expect(rotaPermitida('/veiculos/abc', ['/veiculos'])).toBe(true);
    expect(rotaPermitida('/veiculosx', ['/veiculos'])).toBe(false);
  });

  it('item de lista de veículo abre a ficha', () => {
    expect(linkDoItem(UUID_VEICULO, chamada('buscar_veiculo'), TUDO, 3)).toBe(
      `/veiculos/${UUID_VEICULO}`,
    );
    expect(linkDoItem(UUID_VEICULO, chamada('ficha_veiculo'), TUDO, 0)).toBe(
      `/veiculos/${UUID_VEICULO}`,
    );
    // na ficha, os outros itens são condutores
    expect(linkDoItem(UUID_VEICULO, chamada('ficha_veiculo'), TUDO, 1)).toBeNull();
    expect(linkDoItem(UUID_VEICULO, chamada('opcoes_filtro'), TUDO, 0)).toBeNull();
    expect(linkDoItem(UUID_VEICULO, undefined, TUDO, 0)).toBeNull();
    expect(linkDoItem('RQX1A23', chamada('buscar_veiculo'), TUDO, 0)).toBeNull();
    expect(linkDoItem(UUID_VEICULO, chamada('buscar_veiculo'), ['/painel'], 0)).toBeNull();
  });
});
