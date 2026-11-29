import { describe, expect, it } from 'vitest';
import { RELACAO_SIMULADA, gerarXlsx } from './__fixtures__/xlsx';
import { importarRelacaoVeiculos, normalizarCnh, quebrarFilial } from './relacao-veiculos';
import { lerXlsx, type Aba } from './xlsx';

const CAB = ['PLACA', 'FILIAL', 'CONDUTOR', 'CNH', 'VALIDADE', 'TIPO FROTA', 'USO'];

describe('quebrarFilial', () => {
  it('separa cidade e departamento e acha "(SINISTRADO)"', () => {
    expect(quebrarFilial('Sinop - Serviços (SINISTRADO)')).toMatchObject({
      cidade: 'Sinop',
      departamento: 'servicos',
      sinistrado: true,
    });
    expect(quebrarFilial('LRV - SEM DEPARTAMENTO FIXO')).toMatchObject({
      cidade: 'Lucas do Rio Verde',
      departamento: null,
    });
    expect(quebrarFilial('Sinop -')).toMatchObject({ cidade: 'Sinop', departamento: null });
    expect(quebrarFilial('Sorriso')).toMatchObject({ cidade: 'Sorriso', departamento: null });
    expect(quebrarFilial('Alta Floresta - serviços')).toMatchObject({
      cidade: 'Alta Floresta',
      departamento: 'servicos',
      sinistrado: false,
    });
  });
});

describe('normalizarCnh', () => {
  it('texto de 11 dígitos com zero à esquerda; zeros = sem CNH', () => {
    expect(normalizarCnh(1234567890)).toBe('01234567890');
    expect(normalizarCnh('012.345.678-90')).toBe('01234567890');
    expect(normalizarCnh('00000000000')).toBeNull();
    expect(normalizarCnh(0)).toBeNull();
    expect(normalizarCnh(null)).toBeNull();
    expect(normalizarCnh('123456789012')).toBeUndefined();
  });
});

describe('importarRelacaoVeiculos', () => {
  it('lê o .xlsx sintético: válidos normalizados e erros com aba e linha', async () => {
    const abas = await lerXlsx(await gerarXlsx(RELACAO_SIMULADA));
    const r = importarRelacaoVeiculos(abas);
    expect(r.totalLinhas).toBe(5);
    expect(r.validos.map((v) => v.placa)).toEqual(['TST1A11', 'TST2B22', 'TST3C33', 'TST5E55']);

    const [com, coletivo, sinistrado, moto] = r.validos;
    expect(com).toMatchObject({
      aba: 'Amazônia',
      linha: 4,
      empresa: 'amazonia',
      cidade: 'Sorriso',
      departamento: 'servicos',
      contrato: 'locacao_americas',
      uso: 'individual',
      condutor: {
        nome: 'Fulano de Teste',
        cnh: '01234567890',
        cnhValidade: new Date(Date.UTC(2027, 2, 15)),
      },
    });
    expect(coletivo).toMatchObject({
      cidade: 'Lucas do Rio Verde',
      departamento: 'oficina',
      condutor: null,
      uso: 'coletivo',
      contrato: 'transamerica',
    });
    expect(sinistrado).toMatchObject({ sinistrado: true, contrato: 'proprio' });
    expect(moto).toMatchObject({
      empresa: 'tratormaq',
      cidade: 'Nova Mutum',
      departamento: null,
      condutor: null,
      uso: 'coletivo',
      tipo: 'moto',
      contrato: 'localiza',
    });

    expect(r.erros).toEqual([
      {
        aba: 'Amazônia',
        linha: 7,
        mensagens: ['cidade desconhecida: "Marte"', 'TIPO FROTA desconhecido: "Nave"'],
      },
    ]);
  });

  it('placa inválida, repetida, CNH longa e validade ruim', () => {
    const abas: Aba[] = [
      {
        nome: 'Araguaia',
        linhas: [
          CAB,
          ['XX1', 'Sinop - Peças', 'A', '1', '01/01/2027', 'Localiza', null],
          ['TST1A11', 'Sinop - Peças', 'B', '123456789012', 'ontem', 'Localiza', null],
          ['TST1A12', 'Sinop - Cozinha', 'C', null, null, 'Localiza', null],
          ['TST1A13', '', 'D', null, null, 'Localiza', null],
          ['TST1A14', 'Sinop', 'E', null, null, 'Localiza', 'coletivo'],
          ['TST1A14', 'Sinop', 'E', null, null, 'Localiza', null],
        ],
      },
    ];
    const r = importarRelacaoVeiculos(abas);
    expect(r.validos).toHaveLength(1);
    expect(r.validos[0]).toMatchObject({
      placa: 'TST1A14',
      uso: 'coletivo',
      condutor: { nome: 'E', cnh: null, cnhValidade: null },
    });
    const porLinha = Object.fromEntries(r.erros.map((e) => [e.linha, e.mensagens]));
    expect(porLinha[2]).toEqual(['placa inválida: "XX1"']);
    expect(porLinha[3]).toEqual(['CNH com mais de 11 dígitos', 'VALIDADE da CNH inválida']);
    expect(porLinha[4]).toEqual(['departamento desconhecido: "Cozinha"']);
    expect(porLinha[5]).toEqual(['FILIAL vazia']);
    expect(porLinha[7]).toEqual(['placa repetida (já aparece em Araguaia, linha 6)']);
  });

  it('colunas opcionais MARCA, MODELO e ANO', () => {
    const r = importarRelacaoVeiculos([
      {
        nome: 'Amazonia',
        linhas: [
          [...CAB, 'MARCA', 'MODELO', 'ANO'],
          [
            'TST9Z99',
            'Sorriso - Comercial',
            'X',
            null,
            null,
            'Propria',
            null,
            'Fiat',
            'Strada',
            2024,
          ],
          [
            'TST9Z98',
            'Sorriso - Comercial',
            'X',
            null,
            null,
            'Propria',
            null,
            'Fiat',
            'Strada',
            1900,
          ],
        ],
      },
    ]);
    expect(r.validos[0]).toMatchObject({ marca: 'Fiat', modelo: 'Strada', ano: 2024 });
    expect(r.erros[0]!.mensagens[0]).toMatch(/^ano:/);
    expect(r.avisos).toEqual([]);
  });

  it('coluna desconhecida do cabeçalho vira aviso, não erro', () => {
    const r = importarRelacaoVeiculos([
      {
        nome: 'Amazonia',
        linhas: [
          [...CAB, null, 'Observação', 'PLACA'],
          ['TST9Z97', 'Sorriso - Comercial', 'X', null, null, 'Propria', null, null, 'oi', 'Y'],
        ],
      },
    ]);
    expect(r.erros).toEqual([]);
    expect(r.validos.map((v) => v.placa)).toEqual(['TST9Z97']);
    expect(r.avisos).toEqual([
      'coluna ignorada: "Observação" (aba Amazonia)',
      'coluna ignorada: "PLACA" (aba Amazonia)',
    ]);
  });

  it('aba sem cabeçalho, aba de outra empresa e coluna obrigatória ausente', () => {
    const r = importarRelacaoVeiculos([
      { nome: 'Resumo', linhas: [['Total', 122]] },
      { nome: 'Vazia', linhas: [[null]] },
      { nome: 'Outra Empresa', linhas: [CAB, ['TST1A11', 'Sinop', 'X', null, null, 'Localiza']] },
      { nome: 'Araguaia', linhas: [['PLACA', 'CONDUTOR']] },
    ]);
    expect(r.validos).toEqual([]);
    expect(r.erros).toEqual([
      { aba: 'Resumo', linha: 1, mensagens: ['cabeçalho com a coluna PLACA não encontrado'] },
      {
        aba: 'Outra Empresa',
        linha: 1,
        mensagens: ['aba "Outra Empresa" não corresponde a uma empresa do grupo'],
      },
      {
        aba: 'Araguaia',
        linha: 1,
        mensagens: [
          'coluna obrigatória ausente: "FILIAL"',
          'coluna obrigatória ausente: "TIPO FROTA"',
        ],
      },
    ]);
  });
});
