import { validarCpf } from '@frota/domain';
import { describe, expect, it } from 'vitest';
import { gerarExportSintetico } from './__fixtures__/prime-export';
import { criarAnonimizador } from '@frota/integrations';
import {
  ROTULO_BLOQUEIO_DESCARTADO,
  chavesDoVeiculo,
  dataDaPasta,
  prepararCargaPrime,
} from './importar-prime-carga';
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
    expect(v.chaves[0]).toEqual({ chave: v.chave, tipo: 'placa' });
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

  it('placa nos dois formatos dá a mesma chave principal; chassi e RENAVAM entram como chave', () => {
    const a = criarAnonimizador(CHAVE);
    const antiga = chavesDoVeiculo(a, 'ZZA1000', '9ZZZZZ00ZZZ100000', '10000000000');
    const mercosul = chavesDoVeiculo(a, 'ZZA1A00', '9ZZZZZ00ZZZ100000', null);
    expect(antiga[0]!.chave).toBe(mercosul[0]!.chave);
    expect(antiga.map((c) => c.tipo)).toEqual(['placa', 'placa', 'chassi', 'renavam']);
    // a placa como veio (carga antiga gravou assim) continua entre as chaves
    expect(antiga.map((c) => c.chave)).toContain(a.identificador('veiculo', 'ZZA1000'));
    expect(mercosul.map((c) => c.chave)).toContain(a.identificador('veiculo', 'ZZA1000'));
    expect(chavesDoVeiculo(a, 'ZZA1K00', 'curto', '12')).toHaveLength(1);
  });

  it('a mesma transação em dois arquivos: fica a do arquivo mais novo, com aviso', () => {
    const b = gerarExportSintetico({ meses: 1, abastecimentosPorMes: 5 });
    const nome = Object.keys(b).find((n) => n.includes('abastecimentos_'))!;
    const original = b[nome] as { tabelas: { linhas: Record<string, unknown>[] }[] };
    const copia = structuredClone(original);
    copia.tabelas[0]!.linhas[0]!.quantidadeLitros = '12,500';
    const arquivos = arquivosDe(b);
    arquivos.abastecimentos = [
      { nome, sha256: '', json: original, modificadoEm: new Date('2025-02-01') },
      {
        nome: 'json/abastecimentos_2025-01-01_2025-01-31 (1).json',
        sha256: '',
        json: copia,
        modificadoEm: new Date('2025-03-01'),
      },
    ];
    const c = prepararCargaPrime(arquivos, {
      chave: CHAVE,
      codigoEmpresa: 9001,
      coletadoEmPadrao: AGORA,
    });
    expect(c.abastecimentos).toHaveLength(5);
    expect(c.duplicadas).toBe(5);
    expect(new Set(c.abastecimentos.map((x) => x.codigoPrime)).size).toBe(5);
    expect(c.abastecimentos.every((x) => x.arquivo.endsWith('(1).json'))).toBe(true);
    expect(c.abastecimentos[0]!.litros).toBe(12.5);
    expect(c.avisos).toContainEqual({
      linha: 0,
      mensagem: `${nome}: 5 transações repetidas em json/abastecimentos_2025-01-01_2025-01-31 (1).json; ficou a do arquivo mais novo`,
    });
  });

  it('varredura: nome do condutor no prefixo e no centro de custo vira null, com aviso sem o valor', () => {
    const b = gerarExportSintetico({ meses: 1, abastecimentosPorMes: 6 });
    const pessoas = b['json/condutor.json'] as Record<string, unknown>[];
    const frota = b['json/veiculo.json'] as Record<string, unknown>[];
    const nome = String(pessoas[1]!.nm_condutor); // "CONDUTOR FICTICIO 2"
    const cpf = String(pessoas[2]!.cpf_condutor); // com máscara
    frota[0]!.prefixo_veiculo = `CARRO DO ${nome}`;
    frota[1]!.subunidade = `FIL01 - ${nome.split(' ')[1]}`; // só a parte "FICTICIO"
    frota[2]!.prefixo_veiculo = `reserva ${cpf.replace(/\D/g, '')}`;
    pessoas[0]!.cargo = `motorista de ${String(frota[3]!.placa_veiculo)}`;
    const nomeArq = Object.keys(b).find((n) => n.includes('abastecimentos_'))!;
    const linhas = (b[nomeArq] as { tabelas: { linhas: Record<string, unknown>[] }[] }).tabelas[0]!
      .linhas;
    linhas[1]!.centroDeCustoVeiculo = `CC ${nome.toLowerCase()}`;
    linhas[2]!.centroDeCustoCondutor = `Centro de ` + 'Fictício';
    linhas[3]!.status = 'BLOQUEADA';
    linhas[3]!.ParametroBloqueio = `Bloq por ${nome}`;
    const c = prepararCargaPrime(arquivosDe(b), {
      chave: CHAVE,
      codigoEmpresa: 9001,
      coletadoEmPadrao: AGORA,
    });
    expect(c.veiculos[0]!.prefixo).toBeNull();
    expect(c.veiculos[1]!.subunidade).toBeNull();
    expect(c.veiculos[2]!.prefixo).toBeNull();
    expect(c.veiculos[3]!.prefixo).toBe('FROTA LEVE');
    expect(c.condutores[0]!.cargo).toBeNull();
    const porLinha = new Map(c.abastecimentos.map((x) => [x.linha, x]));
    expect(porLinha.get(2)!.veiculo.centroCusto).toBeNull();
    expect(porLinha.get(3)!.condutor.centroCusto).toBeNull();
    expect(porLinha.get(4)!.parametroBloqueio).toBeNull();
    expect(porLinha.get(4)!.bloqueio).toEqual({
      codigo: 'outro',
      rotulo: ROTULO_BLOQUEIO_DESCARTADO,
    });
    // o que não tem dado pessoal fica como veio
    expect(porLinha.get(5)!.veiculo.centroCusto).toMatch(/^FIL0/);
    expect(c.limpos).toEqual({
      prefixo_veiculo: 2,
      subunidade: 1,
      cargo: 1,
      centroDeCustoVeiculo: 1,
      centroDeCustoCondutor: 1,
      ParametroBloqueio: 1,
    });
    expect(c.avisos).toContainEqual({
      linha: 1,
      mensagem: 'json/veiculo.json: prefixo_veiculo continha dado pessoal: gravado sem ele',
    });
    const texto = JSON.stringify(c);
    expect(texto).not.toContain(nome);
    expect(texto.toLowerCase()).not.toContain(nome.toLowerCase());
    expect(texto).not.toContain(cpf.replace(/\D/g, ''));
    expect(texto).not.toContain('Fictício');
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
