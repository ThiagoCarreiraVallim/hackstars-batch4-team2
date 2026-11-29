import { describe, expect, it } from 'vitest';
import {
  CPF_TESTE,
  abastecimentoBruto,
  condutorBruto,
  cpfFormatado,
  veiculoBruto,
} from './__fixtures__/prime';
import { importarAbastecimentosPrime } from './abastecimentos';
import { importarCondutoresPrime } from './condutores';
import { cartoesDoExport, criarVarredura, valoresPessoaisPrime } from './varredura';
import { importarVeiculosPrime } from './veiculos';

const vazio = { nomes: [], documentos: [], telefones: [], placas: [], chassis: [], emails: [] };

describe('criarVarredura', () => {
  const v = criarVarredura({
    ...vazio,
    nomes: ['JOSÉ DA SILVA PEREIRA'],
    documentos: [CPF_TESTE, '00000123456', '1234567'],
    telefones: ['66990000001'],
    placas: ['TST1234'],
    chassis: ['9BDZZZ11ZZZ000001'],
    emails: ['fulano@exemplo.com'],
  });

  it('acha nome completo e partes com 4+ letras, sem caixa nem acento', () => {
    expect(v.contem('Frota do jose da silva pereira')).toBe(true);
    expect(v.contem('FIL01 - JOSE')).toBe(true);
    expect(v.contem('carro do Pereira')).toBe(true);
    expect(v.contem('SILVA')).toBe(true);
    // "da" sozinho e palavra que só contém a parte não contam
    expect(v.contem('FIL01 - DA')).toBe(false);
    expect(v.contem('SILVANIA')).toBe(false);
  });

  it('acha documento com e sem máscara, telefone sem DDD, placa nos dois formatos, chassi e e-mail', () => {
    expect(v.contem(`cpf ${cpfFormatado(CPF_TESTE)}`)).toBe(true);
    expect(v.contem(`cpf ${CPF_TESTE}`)).toBe(true);
    expect(v.contem('CNH 123456')).toBe(true);
    expect(v.contem('rg 1234567')).toBe(true);
    expect(v.contem('ligar (66) 9 9000-0001')).toBe(true);
    expect(v.contem('ligar 99000-0001')).toBe(true);
    expect(v.contem('carro TST-1234')).toBe(true);
    expect(v.contem('carro tst1c34')).toBe(true);
    expect(v.contem('9bdzzz11zzz000001')).toBe(true);
    expect(v.contem('falar com FULANO@exemplo.com')).toBe(true);
  });

  it('texto sem dado pessoal passa; vazio passa', () => {
    expect(v.contem('FIL01 - SERVICOS')).toBe(false);
    expect(v.contem('FROTA LEVE 2024')).toBe(false);
    expect(v.contem('Media/Km Veiculo em Restr')).toBe(false);
    expect(v.contem(null)).toBe(false);
    expect(v.contem('')).toBe(false);
    // repetir usa o cache e dá o mesmo resultado
    expect(v.contem('FIL01 - JOSE')).toBe(true);
    expect(v.tamanho).toBeGreaterThan(10);
  });

  it('documento curto demais é ignorado (evita falso positivo)', () => {
    const curta = criarVarredura({ ...vazio, documentos: ['123', ''], nomes: ['  '] });
    expect(curta.contem('linha 123')).toBe(false);
    expect(curta.tamanho).toBe(0);
  });
});

describe('valores pessoais do export', () => {
  it('junta nome, documentos, telefone, e-mail, placa, chassi e cartão dos leitores', () => {
    const veiculos = importarVeiculosPrime([veiculoBruto()]).validos;
    const condutores = importarCondutoresPrime([
      condutorBruto({ email_condutor: 'fulano@exemplo.com' }),
    ]).validos;
    const abastecimentos = importarAbastecimentosPrime([abastecimentoBruto()]).validos;
    const cartoes = cartoesDoExport([veiculoBruto()]);
    expect(cartoes).toEqual(['6000111122223333', '6000999988887777']);
    expect(cartoesDoExport(null)).toEqual([]);
    const valores = valoresPessoaisPrime({ veiculos, condutores, abastecimentos, cartoes });
    expect(valores.nomes).toContain('FULANO DE TESTE SILVA');
    expect(valores.documentos).toEqual(expect.arrayContaining([CPF_TESTE, '6000111122223333']));
    expect(valores.placas).toContain('TST1234');
    expect(valores.chassis).toContain('9BDZZZ11ZZZ000001');
    expect(valores.emails).toEqual(['fulano@exemplo.com']);
    const v = criarVarredura(valores);
    expect(v.contem('cartao 6000111122223333')).toBe(true);
    expect(v.contem('FIL01 - FULANO')).toBe(true);
    expect(valoresPessoaisPrime({ veiculos: [], condutores: [], abastecimentos: [] })).toEqual(
      vazio,
    );
  });
});
