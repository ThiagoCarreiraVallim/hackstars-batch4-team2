import { describe, expect, it } from 'vitest';
import { veiculoBruto } from './__fixtures__/prime';
import { importarVeiculosPrime } from './veiculos';

describe('importarVeiculosPrime', () => {
  it('normaliza a linha do Prime para o nosso modelo', () => {
    const r = importarVeiculosPrime([veiculoBruto()]);
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.totalLinhas).toBe(1);
    expect(r.validos[0]).toMatchObject({
      linha: 1,
      codigoPrime: 11,
      placa: 'TST1234',
      marca: 'FIAT',
      modelo: 'STRADA',
      ano: 2022,
      tipo: 'caminhonete',
      tipoPrime: 'UTILITÁRIO',
      combustivel: 'flex',
      capacidadeTanqueL: 55,
      kmAtual: 45210,
      chassi: '9BDZZZ11ZZZ000001',
      renavam: '00123456789',
      cartaoFinal: '3333',
      prefixo: null,
      vinculo: 'proprio',
      ativo: true,
      saldoContratado: 185,
      saldoRestante: 40.14,
      unidade: 'FIL01',
      subunidade: 'FIL01 - SERVICOS',
    });
    expect(r.validos[0]!.cadastradoEm?.toISOString()).toBe('2024-03-15T14:20:30.000Z');
    expect(r.validos[0]!.dadosPrime).toMatchObject({
      controle_intervalo_veiculo: 120,
      cor_veiculo: 'BRANCO',
      cod_unidade_veiculo: 4,
    });
    // número completo do cartão e o cartão auxiliar não saem do leitor
    expect(JSON.stringify(r.validos)).not.toContain('6000111122223333');
    expect(JSON.stringify(r.validos)).not.toContain('6000999988887777');
  });

  it('INDISPONIVEL, zeros e TODOS viram null; desconhecidos viram aviso', () => {
    const r = importarVeiculosPrime({
      tabelas: [
        {
          linhas: [
            veiculoBruto({
              ano_veiculo: 'INDISPONIVEL',
              cap_tanque_veiculo: 0,
              saldo_contratado_veiculo: 0,
              combustivel: 'TODOS',
              vloc_veiculo: 'INDISPONIVEL',
              tipo_veiculo: 'INDISPONIVEL',
              chassi_veiculo: 'INDISPONIVEL',
              renavam_veiculo: null,
              nm_cartao_veiculo: '0',
              status_veiculo: 0,
              prefixo_veiculo: 'FROTA LEVE',
            }),
            veiculoBruto({
              cod_veiculo: 12,
              placa_veiculo: 'TST1A23',
              ano_veiculo: '22/23',
              tipo_veiculo: 'TRATOR',
              combustivel: 'GNV',
              vloc_veiculo: 'COMODATO',
              renavam_veiculo: '12',
            }),
          ],
        },
      ],
    });
    expect(r.erros).toEqual([]);
    expect(r.validos[0]).toMatchObject({
      ano: null,
      capacidadeTanqueL: null,
      saldoContratado: null,
      combustivel: null,
      vinculo: null,
      tipo: null,
      chassi: null,
      renavam: null,
      cartaoFinal: null,
      ativo: false,
      prefixo: 'FROTA LEVE',
    });
    expect(r.validos[1]).toMatchObject({ placa: 'TST1A23', ano: null, tipo: null, vinculo: null });
    expect(r.avisos.map((a) => a.mensagem)).toEqual([
      'ano_veiculo ilegível: gravado sem ano',
      'tipo_veiculo desconhecido: gravado sem tipo',
      'combustivel desconhecido: gravado sem combustível',
      'vloc_veiculo desconhecido: gravado sem vínculo',
      'renavam_veiculo com formato inválido: descartado',
    ]);
    expect(r.avisos.every((a) => a.linha === 2)).toBe(true);
    // o aviso cita a coluna, nunca o valor da célula
    for (const valor of ['TRATOR', 'GNV', 'COMODATO']) {
      expect(JSON.stringify(r.avisos)).not.toContain(valor);
    }
  });

  it('erros por linha sem derrubar o lote e sem repetir o valor', () => {
    const r = importarVeiculosPrime([
      veiculoBruto({ cod_veiculo: null, placa_veiculo: 'XYZ' }),
      veiculoBruto({ km_veiculo: 'muito', cap_tanque_veiculo: 'cheio' }),
      veiculoBruto(),
      veiculoBruto({ placa_veiculo: 'TST-9999' }),
      veiculoBruto({ cod_veiculo: 13 }),
      veiculoBruto({ cod_veiculo: 14, placa_veiculo: 'TST-8888', km_veiculo: -5 }),
      veiculoBruto({ cod_veiculo: 15, placa_veiculo: 'TST-7777', cap_tanque_veiculo: 5000 }),
    ]);
    expect(r.totalLinhas).toBe(7);
    expect(r.validos.map((v) => v.linha)).toEqual([3]);
    expect(r.erros).toEqual([
      { linha: 1, mensagens: ['cod_veiculo inválido', 'placa_veiculo inválida'] },
      { linha: 2, mensagens: ['km_veiculo inválido', 'cap_tanque_veiculo inválido'] },
      { linha: 4, mensagens: ['cod_veiculo repetido (já na linha 3)'] },
      { linha: 5, mensagens: ['placa repetida (já na linha 3)'] },
      { linha: 6, mensagens: ['km_veiculo inválido'] },
      { linha: 7, mensagens: ['capacidadeTanqueL inválido'] },
    ]);
    expect(JSON.stringify(r.erros)).not.toContain('XYZ');
  });

  it('formato desconhecido vira erro na linha 0', () => {
    const r = importarVeiculosPrime('isto não é json de veículos');
    expect(r.erros).toEqual([
      { linha: 0, mensagens: ['formato do arquivo de veículos não reconhecido'] },
    ]);
  });
});
