import { describe, expect, it } from 'vitest';
import {
  anoPrime,
  ativoPrime,
  cartaoFinalPrime,
  cpfPrime,
  combustivelDoProduto,
  combustivelDoVeiculo,
  dataHoraPrime,
  departamentoDaSubunidade,
  diaPrime,
  extrairLinhas,
  inteiroPrime,
  leitor,
  numeroPrime,
  objetosDeMatriz,
  placaPrime,
  statusAbastecimentoPrime,
  textoPrime,
  tipoVeiculoPrime,
  vinculoPrime,
} from './normalizar';

describe('normalização do export do Prime', () => {
  it('textoPrime: INDISPONIVEL, traço e vazio viram null; espaços limpos', () => {
    expect(textoPrime('  FIL01   SERVICOS ')).toBe('FIL01 SERVICOS');
    expect(textoPrime('INDISPONIVEL')).toBeNull();
    expect(textoPrime('indisponível')).toBeNull();
    expect(textoPrime(' - ')).toBeNull();
    expect(textoPrime('--')).toBeNull();
    expect(textoPrime(null)).toBeNull();
    expect(textoPrime(12)).toBe('12');
    expect(textoPrime(Number.NaN)).toBeNull();
    expect(textoPrime(false)).toBe('false');
    expect(textoPrime(new Date('2026-01-01T00:00:00Z'))).toBe('2026-01-01T00:00:00.000Z');
    expect(textoPrime(new Date('x'))).toBeNull();
    expect(textoPrime({})).toBeNull();
  });

  it('numeroPrime: vírgula decimal, milhar e número', () => {
    expect(numeroPrime('312,45')).toBe(312.45);
    expect(numeroPrime('1.234,5')).toBe(1234.5);
    expect(numeroPrime('6,29000000000001')).toBeCloseTo(6.29, 10);
    expect(numeroPrime('R$ 10,00')).toBe(10);
    expect(numeroPrime('49')).toBe(49);
    expect(numeroPrime('12.5')).toBe(12.5);
    expect(numeroPrime(40.14)).toBe(40.14);
    expect(numeroPrime('')).toBeNull();
    expect(numeroPrime('INDISPONIVEL')).toBeNull();
    expect(numeroPrime('abc')).toBeUndefined();
    expect(numeroPrime(Number.POSITIVE_INFINITY)).toBeUndefined();
  });

  it('inteiroPrime: km em texto', () => {
    expect(inteiroPrime('123456')).toBe(123456);
    expect(inteiroPrime(45210.0)).toBe(45210);
    expect(inteiroPrime('12,5')).toBeUndefined();
    expect(inteiroPrime(null)).toBeNull();
  });

  it('dataHoraPrime: dd/mm/aaaa hh:mm:ss em MT, ISO sem fuso e 01/01/2300 = sem data', () => {
    expect(dataHoraPrime('05/02/2025 07:45:10')?.toISOString()).toBe('2025-02-05T11:45:10.000Z');
    expect(dataHoraPrime('05/02/2025')?.toISOString()).toBe('2025-02-05T04:00:00.000Z');
    expect(dataHoraPrime('2025-02-05T07:45:10')?.toISOString()).toBe('2025-02-05T11:45:10.000Z');
    expect(dataHoraPrime('01/01/2300 00:00:00')).toBeNull();
    expect(dataHoraPrime('01/01/1800')).toBeNull();
    expect(dataHoraPrime('31/02/2025')).toBeUndefined();
    expect(dataHoraPrime('05/02/2025 25:00')).toBeUndefined();
    expect(dataHoraPrime('ontem')).toBeUndefined();
    expect(dataHoraPrime('')).toBeNull();
    expect(dataHoraPrime(new Date('2025-02-05T07:45:10Z'))?.toISOString()).toBe(
      '2025-02-05T11:45:10.000Z',
    );
    expect(dataHoraPrime(new Date('x'))).toBeUndefined();
  });

  it('diaPrime: só o dia, meio-dia UTC', () => {
    expect(diaPrime('10/06/2030 00:00:00')?.toISOString()).toBe('2030-06-10T12:00:00.000Z');
    expect(diaPrime('1990-05-17T00:00:00')?.toISOString()).toBe('1990-05-17T12:00:00.000Z');
    expect(diaPrime('01/01/2300 00:00:00')).toBeNull();
    expect(diaPrime('30/02/2030')).toBeUndefined();
    expect(diaPrime(null)).toBeNull();
  });

  it('placaPrime: AAA-9999 e AAA9A99', () => {
    expect(placaPrime('tst-1234')).toBe('TST1234');
    expect(placaPrime('TST1A23')).toBe('TST1A23');
    expect(placaPrime('INDISPONIVEL')).toBeUndefined();
    expect(placaPrime('12-ABC')).toBeUndefined();
  });

  it('cpf, cartão e ano', () => {
    expect(cpfPrime('123.456.789-09')).toBe('12345678909');
    expect(cpfPrime('3456789-09')).toBe('00345678909');
    expect(cpfPrime('000.000.000-00')).toBeNull();
    expect(cpfPrime('1234567890123')).toBeUndefined();
    expect(cartaoFinalPrime('6000111122223333')).toBe('3333');
    expect(cartaoFinalPrime('0')).toBeNull();
    expect(anoPrime('2020/2021')).toBe(2021);
    expect(anoPrime('2019')).toBe(2019);
    expect(anoPrime('INDISPONIVEL')).toBeNull();
    expect(anoPrime('20/21')).toBeUndefined();
    expect(anoPrime('1800')).toBeUndefined();
  });

  it('combustível, vínculo, tipo e status', () => {
    expect(combustivelDoProduto('DIESEL S10')).toBe('diesel');
    expect(combustivelDoProduto('GASOLINA ADITIVADA')).toBe('gasolina');
    expect(combustivelDoProduto('ALCOOL')).toBe('etanol');
    expect(combustivelDoProduto('ARLA 32')).toBeUndefined();
    expect(combustivelDoProduto(null)).toBeUndefined();
    expect(combustivelDoVeiculo('TODOS')).toBeNull();
    expect(combustivelDoVeiculo('FLEX')).toBe('flex');
    expect(combustivelDoVeiculo(null)).toBeNull();
    expect(vinculoPrime('PRÓPRIO')).toBe('proprio');
    expect(vinculoPrime('EMPRESTADO')).toBe('emprestado');
    expect(vinculoPrime(null)).toBeNull();
    expect(vinculoPrime('COMODATO')).toBeUndefined();
    expect(tipoVeiculoPrime('UTILITÁRIO')).toBe('caminhonete');
    expect(tipoVeiculoPrime('LEVE')).toBeNull();
    expect(tipoVeiculoPrime('PESADO')).toBe('caminhao');
    expect(tipoVeiculoPrime('TRATOR')).toBeUndefined();
    expect(tipoVeiculoPrime(null)).toBeNull();
    expect(statusAbastecimentoPrime('OK')).toBe('aprovado');
    expect(statusAbastecimentoPrime('BLOQUEADA')).toBe('recusado');
    expect(statusAbastecimentoPrime('PENDENTE')).toBeUndefined();
    expect(statusAbastecimentoPrime(null)).toBeUndefined();
  });

  it('departamentoDaSubunidade pelo sufixo', () => {
    expect(departamentoDaSubunidade('FIL01 - SERVICOS')).toBe('servicos');
    expect(departamentoDaSubunidade('FIL02-PECAS')).toBe('pecas');
    expect(departamentoDaSubunidade('FIL01 COMERCIAL')).toBe('comercial');
    expect(departamentoDaSubunidade('FIL01 - DIRETORIA')).toBe('administrativo');
    expect(departamentoDaSubunidade('FIL01')).toBeNull();
    expect(departamentoDaSubunidade('FIL01 - 02')).toBeNull();
    expect(departamentoDaSubunidade(null)).toBeNull();
  });

  it('ativoPrime: 0 = inativo', () => {
    expect(ativoPrime(1, 1)).toBe(true);
    expect(ativoPrime(1, 0)).toBe(false);
    expect(ativoPrime('0')).toBe(false);
    expect(ativoPrime(null)).toBe(true);
  });

  it('leitor acha coluna sem acento nem caixa', () => {
    const col = leitor({ ENDEREÇO: 'Rua A', kmAtual: '1' });
    expect(col('endereco')).toBe('Rua A');
    expect(col('kmAtual')).toBe('1');
    expect(col('KMATUAL')).toBe('1');
    expect(col('nada')).toBeUndefined();
  });

  it('objetosDeMatriz pula vazias e cabeçalho repetido', () => {
    const linhas = objetosDeMatriz([
      ['A', 'B', ''],
      ['1', '2', 'x'],
      [null, '', null],
      ['A', 'B', ''],
      ['3', null],
      'lixo' as unknown as unknown[],
    ]);
    expect(linhas).toEqual([
      { linha: 2, dados: { A: '1', B: '2' } },
      { linha: 5, dados: { A: '3', B: null } },
    ]);
    expect(objetosDeMatriz([])).toEqual([]);
  });

  it('extrairLinhas: lista, tabelas do RPA e objeto com lista', () => {
    expect(extrairLinhas([{ a: 1 }, 'x', { a: 2 }])).toEqual([
      { linha: 1, dados: { a: 1 } },
      { linha: 3, dados: { a: 2 } },
    ]);
    expect(extrairLinhas([{ a: 1 }], 'b')).toEqual([]);
    const rpa = {
      tabelas: [
        { linhas: [['FILTRO'], ['MT']] },
        {
          linhas: [
            ['CNPJ', 'POSTO'],
            ['1', 'X'],
          ],
        },
        { linhas: [{ CNPJ: '2' }] },
        'nada',
      ],
    };
    expect(extrairLinhas(rpa, 'cnpj')).toEqual([
      { linha: 4, dados: { CNPJ: '1', POSTO: 'X' } },
      { linha: 5, dados: { CNPJ: '2' } },
    ]);
    expect(extrairLinhas({ veiculos: [{ cod_veiculo: 1 }] }, 'cod_veiculo')).toHaveLength(1);
    expect(extrairLinhas({ veiculos: [{ x: 1 }] }, 'cod_veiculo')).toEqual([]);
    expect(extrairLinhas({ nada: 1 })).toBeNull();
    expect(extrairLinhas('texto')).toBeNull();
    expect(extrairLinhas([])).toEqual([]);
  });
});
