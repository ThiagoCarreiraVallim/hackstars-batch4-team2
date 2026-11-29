import { PLACA_REGEX, validarCpf, validarRenavam } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { abastecimentoBruto, condutorBruto, veiculoBruto } from './__fixtures__/prime';
import { importarAbastecimentosPrime } from './abastecimentos';
import {
  anonimizarAbastecimento,
  anonimizarCondutor,
  anonimizarVeiculo,
  criarAnonimizador,
} from './anonimizar';
import { importarCondutoresPrime } from './condutores';
import { importarVeiculosPrime } from './veiculos';

const CHAVE = 'chave-de-teste-com-mais-de-32-caracteres!!';
const a = criarAnonimizador(CHAVE);

describe('pseudonimização determinística (HMAC)', () => {
  it('exige chave de pelo menos 32 caracteres', () => {
    expect(() => criarAnonimizador('curta')).toThrow(/mínimo 32/);
    expect(() => criarAnonimizador(undefined as unknown as string)).toThrow();
  });

  it('mesma entrada → mesmo fictício; chave diferente → outro fictício', () => {
    const b = criarAnonimizador(CHAVE);
    const outra = criarAnonimizador(`${CHAVE}-outra`);
    expect(a.nome('FULANO DE TAL')).toBe(b.nome('  fulano de   tal '));
    expect(a.cpf('123.456.789-09')).toBe(b.cpf('12345678909'));
    expect(a.cnh('123456')).toBe(a.cnh('00000123456'));
    expect(a.placa('TST-1234')).toBe(a.placa('tst1234'));
    expect(outra.cpf('12345678909')).not.toBe(a.cpf('12345678909'));
    expect(outra.placa('TST1234')).not.toBe(a.placa('TST1234'));
  });

  it('formatos plausíveis e válidos', () => {
    const nome = a.nome('FULANO DE TAL')!;
    expect(nome).toMatch(/^\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+$/u);
    expect(nome.split(' ')[1]).not.toBe(nome.split(' ')[2]);
    const cpf = a.cpf('12345678909')!;
    expect(cpf).toMatch(/^\d{11}$/);
    expect(validarCpf(cpf)).toBe(true);
    expect(cpf).not.toBe('12345678909');
    expect(a.cnh('12345678901')).toMatch(/^[1-9]\d{10}$/);
    expect(a.rg('1234567')).toMatch(/^[1-9]\d{6}$/);
    expect(a.telefone('66990000001')).toMatch(/^99966\d{9}$/);
    expect(a.telefone('123')).toBeNull();
    expect(a.email('Fulano@Exemplo.com')).toMatch(/^pessoa\.[0-9a-f]{10}@anonimo\.invalid$/);
    expect(a.email('fulano@exemplo.com')).toBe(a.email('Fulano@Exemplo.com '));
    const antiga = a.placa('TST1234');
    expect(antiga).toMatch(/^[A-Z]{3}\d{4}$/);
    const mercosul = a.placa('TST1A23');
    expect(mercosul).toMatch(/^[A-Z]{3}\d[A-Z]\d{2}$/);
    expect(PLACA_REGEX.test(mercosul)).toBe(true);
    const chassi = a.chassi('9BDZZZ11ZZZ000001')!;
    expect(chassi).toMatch(/^9BD[A-HJ-NPR-Z0-9]{14}$/);
    expect(chassi).not.toBe('9BDZZZ11ZZZ000001');
    expect(a.chassi('ABC123')).toMatch(/^9ZZ[A-HJ-NPR-Z0-9]{14}$/);
    expect(validarRenavam(a.renavam('00123456789')!)).toBe(true);
    for (const f of [a.nome, a.cpf, a.cnh, a.rg, a.telefone, a.email, a.chassi, a.renavam]) {
      expect(f(null)).toBeNull();
    }
    expect(a.rg('---')).toBeNull();
  });

  it('data desloca de 1 a 180 dias, sempre igual para a mesma data', () => {
    const d = new Date('1990-05-17T12:00:00.000Z');
    const x = a.data(d)!;
    const dias = Math.abs(x.getTime() - d.getTime()) / 86_400_000;
    expect(dias).toBeGreaterThanOrEqual(1);
    expect(dias).toBeLessThanOrEqual(180);
    expect(a.data(new Date(d))).toEqual(x);
    expect(a.data(null)).toBeNull();
  });

  it('colisão é rara e `tentativa` gera outro fictício no mesmo formato', () => {
    const placas = new Set<string>();
    const cpfs = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      placas.add(a.placa(`TST${String(i).padStart(4, '0')}`));
      cpfs.add(a.cpf(String(10_000_000_000 + i))!);
    }
    // o CLI resolve as poucas colisões com `tentativa`; aqui só a ordem de grandeza
    expect(placas.size).toBeGreaterThan(2995);
    expect(cpfs.size).toBeGreaterThan(2995);
    expect(a.placa('TST1234', 1)).not.toBe(a.placa('TST1234'));
    expect(a.placa('TST1234', 1)).toMatch(/^[A-Z]{3}\d{4}$/);
    expect(validarCpf(a.cpf('12345678909', 2)!)).toBe(true);
    expect(a.cpf('12345678909', 2)).not.toBe(a.cpf('12345678909'));
  });

  it('identificador estável, irreversível e por tipo', () => {
    expect(a.identificador('veiculo', 'tst-1234')).toBe(a.identificador('veiculo', 'TST1234'));
    expect(a.identificador('veiculo', 'TST1234')).toMatch(/^[0-9a-f]{32}$/);
    expect(a.identificador('pessoa', 'TST1234')).not.toBe(a.identificador('veiculo', 'TST1234'));
    expect(a.identificador('pessoa', ' cpf:1 ')).toBe(a.identificador('pessoa', 'cpf:1'));
    expect(a.identificador('chassi', ' 9bdzzz11zzz000001')).toBe(
      a.identificador('chassi', '9BDZZZ11ZZZ000001'),
    );
    expect(a.identificador('renavam', '123456789')).toBe(a.identificador('renavam', '00123456789'));
    expect(a.identificador('chassi', '123456789')).not.toBe(
      a.identificador('renavam', '123456789'),
    );
  });

  it('telefone de 10 dígitos, com 55 ou com máscara mantém o DDD', () => {
    expect(a.telefone('6635001234')).toMatch(/^99966\d{9}$/);
    expect(a.telefone('(65) 3500-1234')).toMatch(/^99965\d{9}$/);
    expect(a.telefone('+55 66 99000-0001')).toBe(a.telefone('66990000001'));
    expect(a.telefone('123456789012345')).toBeNull();
  });

  it('o mesmo condutor e o mesmo veículo batem entre arquivos', () => {
    const veiculo = anonimizarVeiculo(a, importarVeiculosPrime([veiculoBruto()]).validos[0]!);
    const condutor = anonimizarCondutor(a, importarCondutoresPrime([condutorBruto()]).validos[0]!);
    const abast = anonimizarAbastecimento(
      a,
      importarAbastecimentosPrime([abastecimentoBruto()]).validos[0]!,
    );
    expect(abast.placa).toBe(veiculo.placa);
    expect(abast.veiculo.chassi).toBe(veiculo.chassi);
    expect(abast.veiculo.renavam).toBe(veiculo.renavam);
    expect(abast.condutor.nome).toBe(condutor.nome);
    expect(abast.condutor.cpf).toBe(condutor.cpf);
    expect(abast.condutor.cnh).toBe(condutor.cnh);
    // o que não é pessoal fica igual
    expect(abast.km).toBe(45210);
    expect(abast.posto?.cnpj).toBeDefined();
    expect(veiculo.unidade).toBe('FIL01');
    expect(condutor.cnhValidade?.toISOString()).toBe('2030-06-10T12:00:00.000Z');
  });

  it('nenhum dado pessoal original sobra no resultado', () => {
    const bruto = condutorBruto();
    const c = anonimizarCondutor(a, importarCondutoresPrime([bruto]).validos[0]!);
    const v = anonimizarVeiculo(a, importarVeiculosPrime([veiculoBruto()]).validos[0]!);
    const x = anonimizarAbastecimento(
      a,
      importarAbastecimentosPrime([abastecimentoBruto()]).validos[0]!,
    );
    const texto = JSON.stringify([c, v, x]);
    for (const original of [
      'FULANO',
      '10020030',
      '123456',
      '1234567',
      '1990-05-17',
      '2015-02-03',
      '990000001',
      'exemplo.com',
      'TST1234',
      '9BDZZZ11ZZZ000001',
      '0123456789',
      '6000111122223333',
    ]) {
      expect(texto, original).not.toContain(original);
    }
  });
});
