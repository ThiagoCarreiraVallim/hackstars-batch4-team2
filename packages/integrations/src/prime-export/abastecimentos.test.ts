import { describe, expect, it } from 'vitest';
import { CNPJ_POSTO, CPF_TESTE, abastecimentoBruto, relatorio } from './__fixtures__/prime';
import { importarAbastecimentosPrime } from './abastecimentos';

describe('importarAbastecimentosPrime', () => {
  it('transação OK com posto, veículo, condutor e números com vírgula', () => {
    const r = importarAbastecimentosPrime(relatorio([abastecimentoBruto()]));
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([]);
    const a = r.validos[0]!;
    expect(a).toMatchObject({
      codigoPrime: '70001',
      placa: 'TST1234',
      km: 45210,
      kmAnterior: 44800,
      produto: 'DIESEL S10',
      combustivel: 'diesel',
      litros: 49.674,
      valor: 312.45,
      cartaoFinal: '3333',
      status: 'aprovado',
      statusPrime: 'OK',
      bloqueio: null,
      tipoVenda: 'TEF',
      kmPorLitro: 8.25,
      kmRodado: 410,
      emissaoCo2Kg: 131.4,
      postoNome: 'AUTO POSTO TESTE',
      cidade: 'CIDADE TESTE',
      condutor: { registro: 501, cpf: CPF_TESTE, cnh: '00000123456' },
      veiculo: { ano: 2022, capacidadeTanqueL: 55, centroCusto: 'FIL01 - SERVICOS' },
      posto: {
        cnpj: CNPJ_POSTO,
        nome: 'AUTO POSTO TESTE',
        razaoSocial: 'POSTO TESTE COMBUSTIVEIS LTDA',
        endereco: 'AV DAS FLORES 100',
        uf: 'MT',
        latitude: -11.8600001,
      },
    });
    expect(a.precoLitro).toBeCloseTo(6.29, 8);
    expect(a.ocorridoEm.toISOString()).toBe('2025-02-05T11:45:10.000Z');
    expect(JSON.stringify(a)).not.toContain('6000111122223333');
  });

  it('bloqueada com motivo classificado; motivo novo e km ruim viram aviso', () => {
    const r = importarAbastecimentosPrime([
      abastecimentoBruto({
        codAbastecimento: '70002',
        status: 'BLOQUEADA',
        ParametroBloqueio: 'Capacidade do tanque exce',
        TipoVenda: 'ERRO 6565',
        kmAtual: '0',
      }),
      abastecimentoBruto({
        codAbastecimento: '70003',
        status: 'BLOQUEADA',
        ParametroBloqueio: 'Limite diario excedido',
        kmAtual: 'abc',
        CNPJ: '123',
        estado: 'Mato Grosso',
        latitude: '0',
      }),
      abastecimentoBruto({
        codAbastecimento: '70004',
        status: 'BLOQUEADA',
        ParametroBloqueio: null,
      }),
    ]);
    expect(r.erros).toEqual([]);
    expect(r.validos[0]).toMatchObject({
      status: 'recusado',
      bloqueio: { codigo: 'capacidade_tanque', rotulo: 'Capacidade do tanque excedida' },
      parametroBloqueio: 'Capacidade do tanque exce',
      tipoVenda: 'ERRO 6565',
      km: null,
    });
    expect(r.validos[1]).toMatchObject({
      bloqueio: { codigo: 'outro', rotulo: 'Limite diario excedido' },
      km: null,
      posto: null,
    });
    expect(r.avisos).toEqual([
      { linha: 2, mensagem: 'kmAtual ilegível: gravado sem km' },
      { linha: 2, mensagem: 'ParametroBloqueio sem classificação: gravado como outro' },
      { linha: 2, mensagem: 'CNPJ do posto ausente ou inválido: posto não cadastrado' },
      { linha: 3, mensagem: 'transação bloqueada sem ParametroBloqueio' },
    ]);
  });

  it('linhas inválidas não derrubam o lote', () => {
    const r = importarAbastecimentosPrime(
      relatorio([
        abastecimentoBruto({ codAbastecimento: '', data: '31/02/2025', placa: '?' }),
        abastecimentoBruto({ combustivel: 'ARLA 32', nomeServico: 'ARLA 32', status: 'PENDENTE' }),
        abastecimentoBruto({ codAbastecimento: '70010', quantidadeLitros: '-1', valor: 'x' }),
        abastecimentoBruto({ codAbastecimento: '70011' }),
        abastecimentoBruto({ codAbastecimento: '70011' }),
        abastecimentoBruto({
          codAbastecimento: '70012',
          posto: null,
          posto_razao: null,
          latitude: '-95',
        }),
        abastecimentoBruto({ codAbastecimento: '70013', EmissaoCO2: -3 }),
      ]),
    );
    expect(r.totalLinhas).toBe(7);
    expect(r.validos.map((v) => v.codigoPrime)).toEqual(['70011', '70012']);
    expect(r.validos[1]).toMatchObject({ postoNome: 'Posto não informado', posto: null });
    expect(r.erros).toEqual([
      { linha: 1, mensagens: ['codAbastecimento vazio', 'data/hora inválida', 'placa inválida'] },
      {
        linha: 2,
        mensagens: ['combustivel (produto) sem combustível conhecido', 'status desconhecido'],
      },
      { linha: 3, mensagens: ['quantidadeLitros inválida', 'valor inválido'] },
      { linha: 5, mensagens: ['codAbastecimento repetido (já na linha 4)'] },
      { linha: 7, mensagens: ['emissaoCo2Kg inválido'] },
    ]);
    expect(r.avisos).toContainEqual({
      linha: 6,
      mensagem: 'dados do posto inválidos: posto não cadastrado',
    });
    expect(importarAbastecimentosPrime(null).erros[0]!.linha).toBe(0);
    // erros e avisos citam o campo, nunca o valor da célula
    const texto = JSON.stringify([r.erros, r.avisos]);
    for (const valor of ['ARLA', 'PENDENTE', '31/02/2025']) expect(texto).not.toContain(valor);
  });

  it('valor acima do que a coluna aceita vira erro (litros, valor) ou null com aviso', () => {
    const r = importarAbastecimentosPrime([
      abastecimentoBruto({
        codAbastecimento: '70020',
        KmHoraPorLitro: '123456789,5',
        EmissaoCO2: 1e9,
        kmAtual: '9999999999',
        valorLitro: '12345678,9',
        capacidade_tanque: '100000000',
      }),
      abastecimentoBruto({ codAbastecimento: '70021', quantidadeLitros: '100000000,5' }),
      abastecimentoBruto({ codAbastecimento: '70022', valor: '99999999999,99' }),
    ]);
    expect(r.validos).toHaveLength(1);
    expect(r.validos[0]).toMatchObject({
      kmPorLitro: null,
      emissaoCo2Kg: null,
      km: null,
      precoLitro: null,
      veiculo: { capacidadeTanqueL: null },
    });
    expect(r.avisos.map((a) => a.mensagem)).toEqual([
      'capacidade_tanque fora do limite: gravado sem ele',
      'kmAtual fora do limite: gravado sem ele',
      'valorLitro fora do limite: gravado sem ele',
      'KmHoraPorLitro fora do limite: gravado sem ele',
      'EmissaoCO2 fora do limite: gravado sem ele',
    ]);
    expect(r.erros).toEqual([
      { linha: 2, mensagens: ['quantidadeLitros fora do limite'] },
      { linha: 3, mensagens: ['valor fora do limite'] },
    ]);
  });
});
