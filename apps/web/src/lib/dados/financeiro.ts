// Fechamento mensal (F05), conciliação de km (F06) e importações (F02). Mock com dados
// SIMULADOS. A conciliação usa a regra pura de @frota/domain, como o backend fará.
import { conciliarKm, type ResultadoConciliacao } from '@frota/domain';
import type { Origem, Tom } from '@frota/ui';

export interface DocumentoFechamento {
  id: string;
  filial: string;
  fornecedor: string;
  cnpj: string;
  valor: number;
  data: string;
  metodo: 'xml' | 'ia';
  centroCusto: string;
  conferencia: { tom: Tom; texto: string };
}

export interface Fechamento {
  mes: string;
  contadores: { xml: number; pdf: number; divergencias: number };
  tempo: { antes: string; agora: string };
  documentos: DocumentoFechamento[];
  pacote: { hash: string; arquivos: { nome: string; hash: string }[]; verificacaoUrl: string };
  simulado: true;
}

export async function obterFechamento(): Promise<Fechamento> {
  return {
    mes: 'novembro/2026',
    contadores: { xml: 41, pdf: 6, divergencias: 3 },
    tempo: { antes: '2 h 40 min', agora: '12 min' },
    documentos: [
      {
        id: 'd1',
        filial: 'Sinop',
        fornecedor: 'Posto Trevo Sinop Ltda',
        cnpj: '12.345.678/0001-90',
        valor: 18_420.55,
        data: '30/11/2026',
        metodo: 'xml',
        centroCusto: 'Serviços · Sinop',
        conferencia: { tom: 'sucesso', texto: 'Bate com o Prime' },
      },
      {
        id: 'd2',
        filial: 'Sinop',
        fornecedor: 'Localiza Fleet S.A.',
        cnpj: '02.286.479/0001-08',
        valor: 31_870,
        data: '25/11/2026',
        metodo: 'xml',
        centroCusto: 'Rateio por veículo',
        conferencia: { tom: 'sucesso', texto: '14 veículos conferidos' },
      },
      {
        id: 'd3',
        filial: 'Sorriso',
        fornecedor: 'Auto Posto Sorriso',
        cnpj: '23.456.789/0001-01',
        valor: 12_940.1,
        data: '30/11/2026',
        metodo: 'xml',
        centroCusto: 'Serviços · Sorriso',
        conferencia: { tom: 'atencao', texto: 'R$ 468,00 acima do Prime' },
      },
      {
        id: 'd4',
        filial: 'Lucas do Rio Verde',
        fornecedor: 'Oficina Mecânica Rio Verde',
        cnpj: '34.567.890/0001-12',
        valor: 2_350,
        data: '18/11/2026',
        metodo: 'ia',
        centroCusto: 'Serviços · Lucas do Rio Verde',
        conferencia: { tom: 'info', texto: 'PDF lido por IA · revisar' },
      },
      {
        id: 'd5',
        filial: 'Cuiabá',
        fornecedor: 'Transamérica Locação',
        cnpj: '45.678.901/0001-23',
        valor: 15_210,
        data: '25/11/2026',
        metodo: 'ia',
        centroCusto: 'Rateio por veículo',
        conferencia: { tom: 'atencao', texto: '1 veículo a mais na fatura' },
      },
      {
        id: 'd6',
        filial: 'Cuiabá',
        fornecedor: 'Posto Cuiabá Centro',
        cnpj: '56.789.012/0001-34',
        valor: 9_880.4,
        data: '30/11/2026',
        metodo: 'xml',
        centroCusto: 'Comercial · Cuiabá',
        conferencia: { tom: 'sucesso', texto: 'Bate com o Prime' },
      },
    ],
    pacote: {
      hash: 'sha256:7c1e…a904',
      arquivos: [
        { nome: 'resumo-novembro-2026.pdf', hash: '7c1e…a904' },
        { nome: 'nfe-xml-41.zip', hash: 'b83f…12dd' },
        { nome: 'faturas-pdf-6.zip', hash: '0a9c…e771' },
        { nome: 'rateio-centro-custo.csv', hash: '44d2…9b10' },
      ],
      verificacaoUrl: '/fechamento?verificar=1',
    },
    simulado: true,
  };
}

export interface LinhaConciliacao {
  placa: string;
  filial: string;
  /** Km pelo hodômetro dos abastecimentos (Prime). */
  kmPrime: number;
  kmRastreador: number;
  kmOs: number;
  resultado: ResultadoConciliacao;
}

export interface Conciliacao {
  periodo: string;
  linhas: LinhaConciliacao[];
  totalSemOs: number;
  valorKm: number;
  simulado: true;
}

const BRUTO_CONCILIACAO: [string, string, number, number, number][] = [
  ['QBX4F21', 'Sinop', 3388, 3412, 2980],
  ['RAC2J09', 'Lucas do Rio Verde', 2795, 2810, 2790],
  ['RAA8B13', 'Sorriso', 1320, 1980, 1540],
  ['QCT7H44', 'Cuiabá', 2251, 2240, 2238],
  ['PZK3C55', 'Nova Mutum', 3090, 3105, 2890],
  ['NJH6D02', 'Rondonópolis', 1699, 1702, 1690],
];

export async function obterConciliacao(): Promise<Conciliacao> {
  const linhas = BRUTO_CONCILIACAO.map(([placa, filial, kmPrime, kmRastreador, kmOs]) => ({
    placa,
    filial,
    kmPrime,
    kmRastreador,
    kmOs,
    resultado: conciliarKm({ kmAbastecido: kmPrime, kmRastreado: kmRastreador, kmFaturado: kmOs }),
  }));
  return {
    periodo: 'novembro/2026',
    linhas,
    totalSemOs: linhas.reduce((s, l) => s + Math.max(0, l.kmRastreador - l.kmOs), 0),
    valorKm: 2.5,
    simulado: true,
  };
}

export interface Importacao {
  id: string;
  fonte: string;
  origem: Origem;
  arquivo: string;
  recebidoEm: string;
  linhas: number;
  erros: number;
  situacao: { tom: Tom; texto: string };
}

export async function listarImportacoes(): Promise<Importacao[]> {
  return [
    {
      id: 'i1',
      fonte: 'Prime (API)',
      origem: 'prime',
      arquivo: 'sincronização automática',
      recebidoEm: 'hoje 14:05',
      linhas: 2914,
      erros: 0,
      situacao: { tom: 'sucesso', texto: 'Em dia' },
    },
    {
      id: 'i2',
      fonte: 'Mobi7 (rastreador)',
      origem: 'mobi7',
      arquivo: 'mobi7-2026-11-28.csv',
      recebidoEm: 'hoje 06:00',
      linhas: 1840,
      erros: 3,
      situacao: { tom: 'atencao', texto: '3 linhas com placa inválida' },
    },
    {
      id: 'i3',
      fonte: 'SigaSul (rastreador)',
      origem: 'sigasul',
      arquivo: 'sigasul-2026-11-26.csv',
      recebidoEm: 'há 2 dias',
      linhas: 412,
      erros: 0,
      situacao: { tom: 'critico', texto: 'Arquivo de 27/11 atrasado' },
    },
    {
      id: 'i4',
      fonte: 'Fatura Localiza',
      origem: 'fatura',
      arquivo: 'localiza-11-2026.pdf',
      recebidoEm: '25/11',
      linhas: 58,
      erros: 1,
      situacao: { tom: 'info', texto: 'Lida por IA · revisar 1 item' },
    },
    {
      id: 'i5',
      fonte: 'NF-e (XML)',
      origem: 'xml',
      arquivo: 'nfe-novembro.zip',
      recebidoEm: '30/11',
      linhas: 41,
      erros: 0,
      situacao: { tom: 'sucesso', texto: 'Lidas sem IA' },
    },
  ];
}

/** Prévia de importação CSV com erros por linha (R7), usada na tela D3. */
export interface PreviaLinha {
  linha: number;
  placa: string;
  data: string;
  km: string;
  erro: string | null;
}

export async function obterPreviaImportacao(): Promise<PreviaLinha[]> {
  return [
    { linha: 2, placa: 'QBX4F21', data: '28/11/2026 06:00', km: '84.322', erro: null },
    { linha: 3, placa: 'RAA8B13', data: '28/11/2026 06:00', km: '38.140', erro: null },
    { linha: 4, placa: 'QBX4F2', data: '28/11/2026 06:00', km: '12.004', erro: 'Placa inválida' },
    { linha: 5, placa: 'PZK3C55', data: '31/11/2026 06:00', km: '55.210', erro: 'Data inválida' },
    { linha: 6, placa: 'NJH6D02', data: '28/11/2026 06:00', km: '-12', erro: 'Km negativo' },
  ];
}
