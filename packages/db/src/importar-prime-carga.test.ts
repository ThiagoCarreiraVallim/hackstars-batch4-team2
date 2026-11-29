import { validarCpf } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { gerarExportSintetico } from './__fixtures__/prime-export';
import { dataDaPasta, prepararCargaPrime } from './importar-prime-carga';
import type { ArquivoPrime, ArquivosPrime } from './importar-prime-pasta';

const CHAVE = 'chave-de-teste-com-mais-de-32-caracteres!!';
const AGORA = new Date('2026-11-28T12:00:00Z');

function arquivosDe(json: Record<string, unknown>): ArquivosPrime {
  const a = (nome: string): ArquivoPrime => ({ nome, sha256: '0'.repeat(64), json: json[nome] });
  const nomes = Object.keys(json);
  return {
    veiculos: a('json/veiculo.json'),
    condutores: a('json/condutor.json'),
    abastecimentos: nomes.filter((n) => n.includes('abastecimentos_')).map(a),
    precosRede: nomes.filter((n) => n.includes('precos_rede')).map(a),
    ilegiveis: [{ nome: 'json/abastecimentos_x.json', motivo: 'JSON inválido' }],
  };
}

describe('prepararCargaPrime', () => {
  const bruto = gerarExportSintetico({ meses: 2, abastecimentosPorMes: 15 });
  const carga = prepararCargaPrime(arquivosDe(bruto), {
    chave: CHAVE,
    codigoEmpresa: 9001,
    coletadoEmPadrao: AGORA,
  });

  it('lê tudo e junta erros (com o arquivo) sem derrubar a carga', () => {
    expect(carga.arquivos).toBe(5);
    expect(carga.veiculos).toHaveLength(8);
    expect(carga.condutores).toHaveLength(6);
    expect(carga.abastecimentos).toHaveLength(30);
    expect(carga.precos[0]!.linhas).toHaveLength(4);
    expect(carga.precos[0]!.coletadoEm.toISOString()).toBe('2026-11-28T12:00:00.000Z');
    expect(carga.linhasTotal).toBe(8 + 6 + 30 + 4);
    expect(carga.erros).toEqual([
      { linha: 0, mensagem: 'json/abastecimentos_x.json: JSON inválido' },
    ]);
  });

  it('nada do dado pessoal original sobra na carga', () => {
    const texto = JSON.stringify(carga);
    const veiculos = bruto['json/veiculo.json'] as Record<string, string>[];
    const condutores = bruto['json/condutor.json'] as Record<string, string | null>[];
    for (const v of veiculos) {
      expect(texto).not.toContain(v.placa_veiculo!.replace('-', ''));
      expect(texto).not.toContain(v.nm_cartao_veiculo);
      if (v.renavam_veiculo) expect(texto).not.toContain(v.renavam_veiculo);
    }
    for (const c of condutores) {
      expect(texto).not.toContain(c.nm_condutor);
      if (c.cpf_condutor) expect(texto).not.toContain(c.cpf_condutor.replace(/\D/g, ''));
      expect(texto).not.toContain(String(c.cnh_condutor).padStart(11, '0'));
      if (c.email_condutor) expect(texto).not.toContain(c.email_condutor);
    }
    expect(texto).not.toContain('CONDUTOR SO NO HISTORICO');
  });

  it('chaves e reservas: mesmo veículo e pessoa batem entre arquivos', () => {
    const v = carga.veiculos[0]!;
    const doVeiculo = carga.abastecimentos.filter((x) => x.chaveVeiculo === v.chave);
    expect(doVeiculo.length).toBeGreaterThan(0);
    expect(doVeiculo.every((x) => x.placa === v.placa && x.placas[0] === v.placa)).toBe(true);
    expect(new Set(v.placas).size).toBe(4);
    const c = carga.condutores[0]!;
    expect(c.cpfs[0]).toBe(c.cpf);
    expect(c.cpfs.every((x) => validarCpf(x))).toBe(true);
    const doCondutor = carga.abastecimentos.find((x) => x.condutor.registro === c.codigoPrime);
    expect(doCondutor?.chaveCondutor).toBe(c.chave);
    // sem CPF: chave por empresa + registro, sem reservas
    const semCpf = carga.condutores.find((x) => x.cpf === null)!;
    expect(semCpf.cpfs).toEqual([]);
    expect(semCpf.chave).toMatch(/^[0-9a-f]{32}$/);
  });

  it('chave curta aborta antes de ler qualquer coisa', () => {
    expect(() =>
      prepararCargaPrime(arquivosDe(bruto), {
        chave: 'x',
        codigoEmpresa: 1,
        coletadoEmPadrao: AGORA,
      }),
    ).toThrow(/mínimo 32/);
  });

  it('pasta sem arquivos dá carga vazia; data da pasta como coleta', () => {
    const vazia = prepararCargaPrime(
      {
        veiculos: null,
        condutores: null,
        abastecimentos: [],
        precosRede: [{ nome: 'precos_rede/2026-10-01/precos_rede.json', sha256: '', json: [] }],
        ilegiveis: [],
      },
      { chave: CHAVE, codigoEmpresa: 1, coletadoEmPadrao: AGORA },
    );
    expect(vazia.veiculos).toEqual([]);
    expect(vazia.precos[0]!.coletadoEm.toISOString()).toBe('2026-10-01T12:00:00.000Z');
    expect(dataDaPasta('sem-data')).toBeNull();
  });
});
