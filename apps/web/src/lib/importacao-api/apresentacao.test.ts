import { describe, expect, it } from 'vitest';
import { importacao, resultadoPessoas, resultadoSemValidas } from './__fixtures__/respostas';
import {
  AMOSTRA_MAX,
  CARTOES_FONTE,
  COLUNAS_ESPERADAS,
  PLANILHA_FROTA_COM_PRIME,
  amostraDaPrevia,
  contadoresDaPrevia,
  podeAplicar,
  resumoImportacao,
  rotuloFonte,
  textoAplicar,
  textoConfirmacao,
  textoResultado,
} from './apresentacao';
import type { LinhaFrota, LinhaOrcamento } from './api';

describe('cartões e colunas', () => {
  it('cinco fontes; Prime só leitura; frota avisa do Prime', () => {
    expect(CARTOES_FONTE.map((c) => c.fonte)).toEqual([
      'prime',
      'planilha_orcamento',
      'planilha_frota',
      'planilha_pessoas',
      'planilha_unidades',
    ]);
    expect(CARTOES_FONTE[0]!.somenteLeitura).toBe(true);
    expect(CARTOES_FONTE.find((c) => c.fonte === 'planilha_frota')!.aviso).toBe(
      PLANILHA_FROTA_COM_PRIME,
    );
    expect(COLUNAS_ESPERADAS.map((c) => c.fonte)).toHaveLength(4);
    expect(COLUNAS_ESPERADAS.find((c) => c.fonte === 'planilha_unidades')!.obrigatorias).toBe(
      'unidade;cidade;uf',
    );
  });

  it('rótulo da fonte', () => {
    expect(rotuloFonte('prime')).toBe('Prime');
    expect(rotuloFonte('planilha_pessoas')).toBe('Base de pessoas');
    expect(rotuloFonte('mobi7')).toBe('mobi7');
  });

  it('resumo da última importação: data no fuso de MT e quem enviou', () => {
    expect(resumoImportacao(importacao)).toBe('10/03 11:30 · por ana.teste');
  });
});

describe('prévia', () => {
  it('contadores: lidas, válidas, com erro, avisos', () => {
    expect(contadoresDaPrevia(resultadoPessoas).map((c) => [c.rotulo, c.valor])).toEqual([
      ['Linhas lidas', 3],
      ['Válidas', 1],
      ['Com erro', 1],
      ['Avisos', 1],
    ]);
  });

  it('Aplicar só com linha válida e ainda não aplicada', () => {
    expect(podeAplicar(resultadoPessoas)).toBe(true);
    expect(podeAplicar(resultadoSemValidas)).toBe(false);
    expect(podeAplicar({ ...resultadoPessoas, aplicada: true })).toBe(false);
    expect(podeAplicar(null)).toBe(false);
  });

  it('confirmação e resultado', () => {
    expect(textoConfirmacao(1)).toBe('Gravar 1 linha? As linhas com erro ficam de fora.');
    expect(textoConfirmacao(1200)).toBe('Gravar 1.200 linhas? As linhas com erro ficam de fora.');
    expect(textoAplicar(1)).toBe('Aplicar 1 linha válida');
    expect(textoAplicar(1200)).toBe('Aplicar 1.200 linhas válidas');
    expect(textoResultado(resultadoPessoas)).toBe('Nada foi gravado.');
    expect(
      textoResultado({
        ...resultadoPessoas,
        aplicacao: { criados: 2, atualizados: 1, avisos: [] },
      }),
    ).toBe('2 criados e 1 atualizados.');
  });

  it('amostra de pessoas: pseudonimizada e com CNH/celular como vieram da API', () => {
    const a = amostraDaPrevia(resultadoPessoas.previa);
    expect(a.pseudonimizado).toBe(true);
    expect(a.linhas[0]!.celulas).toEqual([
      'Pessoas',
      '2',
      'Pessoa Fictícia 0001',
      'X01 - SERVICOS',
      'Serviços',
      'Técnico',
      '*******1234 (AB)',
      '20/05/2027',
      '+999 66 *****-1234',
      'Ativo',
    ]);
    const sem = amostraDaPrevia({
      fonte: 'planilha_pessoas',
      linhas: [
        {
          ...(resultadoPessoas.previa.linhas[0] as never as object),
          cnhCategoria: null,
          cnhValidade: null,
          telefone: null,
          setor: null,
          cargo: null,
          ativo: false,
        } as never,
      ],
    });
    expect(sem.linhas[0]!.celulas.slice(4)).toEqual(['—', '—', '*******1234', '—', '—', 'Inativo']);
  });

  it('amostra limita a 20 linhas', () => {
    const linha = resultadoPessoas.previa.linhas[0] as never as object;
    const linhas = Array.from({ length: 30 }, (_, i) => ({ ...linha, linha: i + 2 })) as never;
    expect(amostraDaPrevia({ fonte: 'planilha_pessoas', linhas }).linhas).toHaveLength(AMOSTRA_MAX);
  });

  it('amostra do orçamento, da frota e das unidades', () => {
    const orc: LinhaOrcamento = {
      aba: '2026',
      linha: 12,
      competencia: '2026-02-01',
      area: 'servicos',
      areaNome: 'Serviços',
      categoria: 'manutencao_frota',
      origem: 'financeiro_local',
      previsto: 1500,
      realizado: null,
    };
    const a = amostraDaPrevia({ fonte: 'planilha_orcamento', linhas: [orc] });
    expect(a.linhas[0]!.celulas).toEqual([
      '2026',
      '12',
      '02/2026',
      'Serviços',
      'manutencao_frota',
      'financeiro_local',
      'R$ 1.500,00',
      '—',
    ]);
    expect(a.numericas).toEqual([1, 6, 7]);
    expect(
      amostraDaPrevia({ fonte: 'planilha_orcamento', linhas: [{ ...orc, competencia: 'x' }] })
        .linhas[0]!.celulas[2],
    ).toBe('x');

    const frota: LinhaFrota = {
      aba: 'AMAZONIA',
      linha: 5,
      empresa: 'amazonia',
      placa: 'TST1A11',
      filialTexto: 'Cidade Teste - Serviços',
      cidade: 'Cidade Teste',
      departamento: null,
      sinistrado: false,
      condutor: null,
      contrato: 'propria',
      uso: 'individual',
      tipo: null,
      marca: null,
      modelo: null,
      ano: null,
    };
    expect(
      amostraDaPrevia({ fonte: 'planilha_frota', linhas: [frota] }).linhas[0]!.celulas,
    ).toEqual(['AMAZONIA', '5', 'TST1A11', 'amazonia', 'Cidade Teste', '—', 'propria', '—']);
    const uni = amostraDaPrevia({
      fonte: 'planilha_unidades',
      linhas: [{ aba: 'csv', linha: 2, unidade: 'X01 - A', codigo: 'X01', cidade: 'C', uf: 'MT' }],
    });
    expect(uni.linhas[0]!.celulas).toEqual(['csv', '2', 'X01 - A', 'X01', 'C', 'MT']);
    expect(uni.pseudonimizado).toBe(false);
  });
});
