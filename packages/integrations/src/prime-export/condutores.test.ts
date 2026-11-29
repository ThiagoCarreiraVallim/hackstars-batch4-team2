import { describe, expect, it } from 'vitest';
import { CPF_TESTE, condutorBruto } from './__fixtures__/prime';
import { importarCondutoresPrime } from './condutores';

describe('importarCondutoresPrime', () => {
  it('normaliza CPF, CNH (zeros à esquerda), datas, telefone e e-mail', () => {
    const r = importarCondutoresPrime([condutorBruto()]);
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([]);
    const c = r.validos[0]!;
    expect(c).toMatchObject({
      codigoPrime: 501,
      nome: 'FULANO DE TESTE SILVA',
      cpf: CPF_TESTE,
      cnh: '00000123456',
      cnhCategoria: 'AB',
      rg: '1234567',
      telefone: '66990000001',
      email: 'fulano.teste@exemplo.com.br',
      cargo: 'MECANICO',
      unidade: 'FIL01',
      subunidade: 'FIL01 - COMERCIAL',
      ativo: true,
    });
    expect(c.cnhValidade?.toISOString()).toBe('2030-06-10T12:00:00.000Z');
    expect(c.nascimento?.toISOString()).toBe('1990-05-17T12:00:00.000Z');
    expect(c.cnhEmissao?.toISOString()).toBe('2015-02-03T12:00:00.000Z');
  });

  it('sem CPF, validade 2300, telefone em texto e e-mail ruim: grava sem eles', () => {
    const r = importarCondutoresPrime([
      condutorBruto({
        cpf_condutor: null,
        val_condutor: '01/01/2300 00:00:00',
        tel_condutor: 'NAO TEM',
        email_condutor: 'sem email',
        cargo: 'INDISPONIVEL',
        id_status: 0,
        nm_unidade: null,
        dtnasc_condutor: null,
      }),
      condutorBruto({
        reg_condutor: 502,
        cpf_condutor: '1234567890123',
        val_condutor: '99/99/9999',
      }),
    ]);
    expect(r.erros).toEqual([]);
    expect(r.validos[0]).toMatchObject({
      cpf: null,
      cnhValidade: null,
      telefone: null,
      email: null,
      cargo: null,
      ativo: false,
      unidade: null,
      nascimento: null,
    });
    expect(r.avisos).toEqual([
      { linha: 2, mensagem: 'cpf_condutor com formato inválido: gravado sem CPF' },
      { linha: 2, mensagem: 'val_condutor ilegível: gravado sem validade' },
    ]);
  });

  it('erros: registro, nome e CNH; repetido; nada de dado pessoal na mensagem', () => {
    const r = importarCondutoresPrime({
      condutores: [
        condutorBruto({ reg_condutor: 'x', nm_condutor: ' ', cnh_condutor: null }),
        condutorBruto(),
        condutorBruto({ nm_condutor: 'OUTRA PESSOA' }),
        condutorBruto({ reg_condutor: 503, cat_condutor: 'ABCDEFG' }),
      ],
    });
    expect(r.validos).toHaveLength(1);
    expect(r.erros).toEqual([
      {
        linha: 1,
        mensagens: [
          'reg_condutor inválido',
          'nm_condutor vazio',
          'cnh_condutor ausente ou inválida',
        ],
      },
      { linha: 3, mensagens: ['reg_condutor repetido (já na linha 2)'] },
      { linha: 4, mensagens: ['cnhCategoria inválido'] },
    ]);
    expect(JSON.stringify(r.erros)).not.toMatch(/OUTRA|FULANO|\d{6,}/);
    expect(importarCondutoresPrime(42).erros[0]!.linha).toBe(0);
  });
});
