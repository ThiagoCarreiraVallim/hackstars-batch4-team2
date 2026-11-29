// Export do Prime 100 % SINTÉTICO, no mesmo layout do real (perfil em docs/DADOS-REAIS.md):
// nomes, CPFs, placas, CNPJs e unidades inventados, gerados de forma determinística.
// Serve aos testes e ao ensaio local de volume (`gerarExportSintetico({ ... })`).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { completarCnpj, completarCpf } from '@frota/domain';

export interface OpcoesExportSintetico {
  veiculos?: number;
  condutores?: number;
  meses?: number;
  abastecimentosPorMes?: number;
  postos?: number;
  /** Primeiro mês (AAAA-MM). */
  inicio?: string;
}

function prng(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SUBUNIDADES: [unidade: string, sub: string][] = [
  ['FIL01', 'FIL01 - SERVICOS'],
  ['FIL01', 'FIL01 - COMERCIAL'],
  ['FIL01', 'FIL01 - PECAS'],
  ['FIL01  SERVICOS', 'FIL01  SERVICOS'],
  ['FIL02', 'FIL02 - COMERCIAL'],
  ['FIL02-SERVICOS', 'FIL02-SERVICOS'],
];
const MODELOS: [marca: string, modelo: string, tanque: number, comb: string, tipo: string][] = [
  ['FIAT', 'STRADA', 55, 'FLEX', 'LEVE'],
  ['TOYOTA', 'HILUX', 80, 'DIESEL', 'UTILITÁRIO'],
  ['HONDA', 'CG 125', 16, 'GASOLINA', 'MOTO'],
  ['FIAT', 'UNO', 48, 'FLEX', 'PASSEIO'],
  ['FORD', 'F350', 110, 'DIESEL', 'PESADO'],
];
const MOTIVOS = [
  'Media/Km Veiculo em Restr',
  'Venda Cancelada',
  'Condutor nao autorizado p',
  'Combustivel nao autorizad',
  'Capacidade do tanque exce',
];
const PRENOMES = ['TESTE', 'FICTICIO', 'EXEMPLO', 'MODELO', 'AMOSTRA'];
const dois = (n: number) => String(n).padStart(2, '0');
const brl = (n: number, casas = 2) => n.toFixed(casas).replace('.', ',');

export function placaSintetica(i: number) {
  const l = (n: number) => String.fromCharCode(65 + (n % 26));
  return i % 2 === 0
    ? `ZZ${l(i)}-${String(1000 + i).slice(-4)}`
    : `ZZ${l(i)}${i % 10}${l(i + 3)}${dois(i % 100)}`;
}

export function gerarExportSintetico(o: OpcoesExportSintetico = {}): Record<string, unknown> {
  const r = prng(20_261_128);
  const int = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
  const nVeiculos = o.veiculos ?? 8;
  const nCondutores = o.condutores ?? 6;
  const nPostos = o.postos ?? 4;
  const meses = o.meses ?? 2;
  const porMes = o.abastecimentosPorMes ?? 10;
  const [anoInicio, mesInicio] = (o.inicio ?? '2025-01').split('-').map(Number) as [number, number];

  const veiculos = Array.from({ length: nVeiculos }, (_, i) => {
    const [marca, modelo, tanque, comb, tipo] = MODELOS[i % MODELOS.length]!;
    const [unidade, sub] = SUBUNIDADES[i % SUBUNIDADES.length]!;
    return {
      cod_veiculo: i + 1,
      cod_master_veiculo: 0,
      mo_veiculo: modelo,
      ma_veiculo: marca,
      placa_veiculo: placaSintetica(i),
      cod_unidade_veiculo: (i % SUBUNIDADES.length) + 1,
      prefixo_veiculo: i % 3 === 0 ? 'FROTA LEVE' : null,
      vloc_veiculo: ['PROPRIO', 'LOCADO', 'EMPRESTADO', 'INDISPONIVEL'][i % 4],
      tipocomb_veiculo: 2,
      controle_tipo_veiculo: i % 3,
      saldo_restante_veiculo: i % 2 ? 40.14 : 0.0,
      saldo_contratado_veiculo: i % 2 ? 185.0 : 0.0,
      km_veiculo: 10_000 + i * 1_500,
      cap_tanque_veiculo: tanque,
      nm_cartao_veiculo: `600000000000${String(1000 + i).slice(-4)}`,
      chassi_veiculo: i % 5 === 4 ? 'INDISPONIVEL' : `9ZZZZZ00ZZZ${String(100000 + i).slice(-6)}`,
      status_veiculo: i % 7 === 6 ? 0 : 1,
      ano_veiculo: i % 6 === 5 ? 'INDISPONIVEL' : `${2018 + (i % 6)}/${2019 + (i % 6)}`,
      cor_veiculo: 'BRANCO',
      tipo_veiculo: tipo,
      controle_intervalo_veiculo: 120,
      renavam_veiculo: i % 4 === 3 ? null : String(10_000_000_000 + i * 7),
      data_cadastro_veiculo: `0${(i % 9) + 1}/03/2024 10:00:00`,
      id_status: 1,
      unidade,
      subunidade: sub,
      combustivel: comb,
      nome_cidade: null,
    };
  });

  const condutores = Array.from({ length: nCondutores }, (_, i) => {
    const [unidade, sub] = SUBUNIDADES[i % SUBUNIDADES.length]!;
    const cpf = completarCpf(String(900_000_000 + i * 13));
    return {
      reg_condutor: 100 + i,
      nm_condutor: `CONDUTOR ${PRENOMES[i % PRENOMES.length]} ${i + 1}`,
      cnh_condutor: String(1_000_000 + i * 17),
      val_condutor: `10/0${(i % 9) + 1}/2029 00:00:00`,
      status_condutor: 1,
      tel_condutor: i % 2 ? `(66) 9 9100-${String(1000 + i).slice(-4)}` : null,
      cargo: i % 2 ? 'MECANICO' : 'INDISPONIVEL',
      cpf_condutor:
        i === nCondutores - 1
          ? null
          : `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`,
      id_status: 1,
      rg_condutor: String(5_000_000 + i),
      cat_condutor: i % 2 ? 'AB' : 'B',
      dtnasc_condutor: `19${80 + (i % 20)}-0${(i % 9) + 1}-15T00:00:00`,
      dt_emissao_cnh: '2015-02-03T00:00:00',
      email_condutor: i % 3 === 0 ? `condutor${i}@exemplo.invalid` : null,
      nm_unidade: unidade,
      nm_subunidade: sub,
      dt_cadastro_condutor: '02/01/2024 08:00:00',
    };
  });

  const postos = Array.from({ length: nPostos }, (_, i) => {
    const cnpj = completarCnpj(`99${String(100_000 + i).padStart(6, '0')}0001`);
    return {
      cnpj,
      fmt: `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}`,
      nome: `POSTO SINTETICO ${i + 1}`,
    };
  });

  const arquivos: Record<string, unknown> = {
    'json/veiculo.json': veiculos,
    'json/condutor.json': condutores,
  };
  let cod = 50_000;
  // um veículo e um condutor que só existem no histórico (saíram do cadastro)
  const placaHistorico = placaSintetica(nVeiculos + 50);
  for (let m = 0; m < meses; m++) {
    const ano = anoInicio + Math.floor((mesInicio - 1 + m) / 12);
    const mes = ((mesInicio - 1 + m) % 12) + 1;
    const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    const linhas = Array.from({ length: porMes }, (_, k) => {
      const historico = k === 0 && m === 0;
      const v = veiculos[int(0, veiculos.length - 1)]!;
      const c = condutores[int(0, condutores.length - 1)]!;
      const p = postos[int(0, postos.length - 1)]!;
      const litros = int(1000, 7000) / 100;
      const preco = int(550, 690) / 100;
      const bloqueada = r() < 0.08;
      const produto = v.combustivel === 'DIESEL' ? 'DIESEL S10' : r() < 0.3 ? 'ALCOOL' : 'GASOLINA';
      return {
        posto: p.nome,
        posto_razao: `${p.nome} LTDA`,
        endereco: ` AV SINTETICA ${k}`,
        estado: 'MT',
        cod_terminal: String(9_000_000_000 + postos.indexOf(p)),
        latitude: '-11.8600001',
        longitude: '-55.5000001',
        CNPJ: p.fmt,
        Cidade: 'CIDADE SINTETICA',
        Bairro: 'CENTRO',
        data: `${dois(int(1, ultimo))}/${dois(mes)}/${ano}`,
        hora: `${dois(int(5, 21))}:${dois(int(0, 59))}:${dois(int(0, 59))}`,
        kmAtual: String(v.km_veiculo + k * 100),
        kmAnterior: String(v.km_veiculo + k * 100 - 350),
        combustivel: produto,
        valor: brl(litros * preco),
        numeroCartao: v.nm_cartao_veiculo,
        valorLitro: brl(preco, 14),
        quantidadeLitros: brl(litros, 3),
        tipo_servico: '1',
        codAbastecimento: String(cod++),
        status: bloqueada ? 'BLOQUEADA' : 'OK',
        ParametroBloqueio: bloqueada ? MOTIVOS[int(0, MOTIVOS.length - 1)] : null,
        UltimaObservacaoAbastecimento: ' - ',
        TipoVenda: bloqueada ? 'ERRO 6565' : 'TEF',
        placa: historico ? placaHistorico : v.placa_veiculo,
        prefixo: v.prefixo_veiculo,
        modelo: v.mo_veiculo,
        centroDeCustoVeiculo: v.subunidade,
        marca: v.ma_veiculo,
        // o veículo que só existe no histórico tem chassi e RENAVAM próprios
        renavam: historico ? null : v.renavam_veiculo,
        ano_veiculo: v.ano_veiculo,
        capacidade_tanque: v.cap_tanque_veiculo,
        nome_cidade: 'CIDADE SINTETICA',
        cor: 'BRANCO',
        chassi: historico ? null : v.chassi_veiculo,
        KmHoraPorLitro: brl(350 / litros),
        KmHoraRodado: '350',
        TipoFrota: 'LEVE',
        EmissaoCO2: Math.round(litros * 2.6 * 100) / 100,
        condutor: historico ? 'CONDUTOR SO NO HISTORICO' : c.nm_condutor,
        registroCondutor: historico ? '999' : String(c.reg_condutor),
        cnhcondutor: historico ? '99999999999' : String(c.cnh_condutor).padStart(11, '0'),
        cpfcondutor: historico ? '999.888.777-66' : c.cpf_condutor,
        centroDeCustoCondutor: c.nm_subunidade,
        nomeServico: produto,
      };
    });
    const fim = `${ano}-${dois(mes)}-${dois(ultimo)}`;
    arquivos[`json/abastecimentos_${ano}-${dois(mes)}-01_${fim}.json`] = {
      cliente: '9001',
      relatorio: 'abastecimentos',
      data: `${dois(ultimo)}/${dois(mes)}/${ano}`,
      url: 'https://exemplo.invalid/relatorio',
      tabelas: [{ id: '', linhas }],
    };
  }
  const cabecalho = [
    'POSTO',
    'CNPJ',
    'STATUS',
    'ENDEREÇO',
    'CIDADE',
    'TELEFONE',
    'GASOLINA',
    'GASOLINA ANP',
    'ALCOOL',
    'ALCOOL ANP',
    'DIESEL',
    'DIESEL ANP',
    'DIESEL S10',
    'DIESEL S10 ANP',
    'HORARIO DE FUNCIONAMENTO',
    'DATA ATUALIZAÇÃO POSTO',
    'DATA ATUALIZAÇÃO ANP',
    'LAVAGEM SIMPLES',
    'LAVAGEM COMPLETA',
  ];
  arquivos['precos_rede/2026-11-28/0515/precos_rede.json'] = {
    cliente: '9001',
    relatorio: 'precos_da_rede',
    data: '28/11/2026',
    url: 'https://exemplo.invalid/precos',
    tabelas: [
      {
        id: '',
        linhas: [
          cabecalho,
          ...postos.map((p, i) => [
            p.nome,
            p.fmt,
            'ATIVO',
            `Av Sintetica ${i}`,
            'CIDADE SINTETICA',
            '(66) 3500-0000',
            brl(6.39 + i / 100, 3),
            '0,000',
            brl(4.59, 3),
            '0,000',
            '0,000',
            '0,000',
            brl(6.19, 3),
            '0,000',
            '24 horas',
            `27/11/2026 ${dois(i % 24)}:${dois(i % 60)}:00`,
            '--',
            '0,000',
            '3000,000',
          ]),
        ],
      },
    ],
  };
  return arquivos;
}

export async function escreverExportSintetico(dir: string, o: OpcoesExportSintetico = {}) {
  const arquivos = gerarExportSintetico(o);
  for (const [nome, json] of Object.entries(arquivos)) {
    const caminho = path.join(dir, ...nome.split('/'));
    await mkdir(path.dirname(caminho), { recursive: true });
    await writeFile(caminho, JSON.stringify(json, null, 1), 'utf8');
  }
  return arquivos;
}
