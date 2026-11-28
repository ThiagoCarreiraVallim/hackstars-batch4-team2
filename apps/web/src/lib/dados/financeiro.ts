// Fechamento mensal (F05) e conciliação de km (F06). Mock com dados
// SIMULADOS. A conciliação usa a regra pura de @frota/domain, como o backend fará.
import { conciliarKm, type ResultadoConciliacao } from '@frota/domain';
import type { Tom } from '@frota/ui';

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
  departamento: string;
  /** Km pelo hodômetro dos abastecimentos (Prime). */
  kmPrime: number;
  kmRastreador: number;
  /** Km faturado em OS; null quando o departamento não fatura km (não se aplica). */
  kmOs: number | null;
  resultado: ResultadoConciliacao;
  /** Maior diferença entre as fontes, em % (da regra do domínio). */
  maiorDesvioPct: number;
  /** "O que pode explicar" do painel lateral (texto da análise, simulado). */
  explicacao: string;
}

export interface Conciliacao {
  periodo: string;
  linhas: LinhaConciliacao[];
  resumo: {
    kmRastreados: number;
    veiculosComDados: number;
    kmFaturados: number;
    kmSemOs: number;
    veiculosComDesvio: number;
  };
  /** Mesmo valor que totalSemOs × valorKm dá a cobrança possível. */
  totalSemOs: number;
  valorKm: number;
  toleranciaPct: number;
  simulado: true;
}

// [placa, filial, departamento, abastecido, rastreado, faturado (null = não fatura), explicação]
const BRUTO_CONCILIACAO: [string, string, string, number, number, number | null, string][] = [
  [
    'RAA8B13',
    'Sorriso',
    'Serviços',
    4120,
    3380,
    3310,
    'Abasteceu cerca de 740 km a mais do que rodou. Em 27/11 entraram 78 L em um tanque de 58 L. Vale checar o cupom do posto e o cartão usado.',
  ],
  [
    'QBX4F21',
    'Sinop',
    'Serviços',
    3460,
    3412,
    2980,
    '432 km rodados em atendimento sem OS correspondente. Provável deslocamento não cobrado do cliente em 19/11 e 22/11.',
  ],
  [
    'QCT7H44',
    'Cuiabá',
    'Serviços',
    2890,
    2310,
    2290,
    'Rastreador SigaSul sem dados entre 10/11 e 14/11. A diferença pode ser falta de sinal, não uso indevido.',
  ],
  [
    'RAC2J09',
    'Lucas do Rio Verde',
    'Peças',
    2240,
    1960,
    null,
    'O departamento de Peças não fatura km. A diferença entre abastecido e rastreado está em 14%: acima do limite de alerta.',
  ],
  [
    'QDE1K77',
    'Nova Mutum',
    'Serviços',
    3020,
    2990,
    2610,
    '380 km sem OS. Duas visitas técnicas sem ordem aberta no sistema.',
  ],
  [
    'RBF5C30',
    'Lucas do Rio Verde',
    'Comercial',
    1880,
    1840,
    null,
    'Dentro do esperado para a área comercial.',
  ],
  ['QAH9D02', 'Tapurah', 'Serviços', 2510, 2480, 2450, 'Dentro do esperado.'],
  [
    'RCK3E58',
    'Porto dos Gaúchos',
    'Serviços',
    2960,
    2600,
    2200,
    '400 km sem OS e abastecimento 13% acima do rodado.',
  ],
];

const TOLERANCIA_PCT = 10;

/** GET /conciliacao?mes=2026-11 — linhas do maior para o menor desvio. */
export async function obterConciliacao(): Promise<Conciliacao> {
  const linhas: LinhaConciliacao[] = BRUTO_CONCILIACAO.map(
    ([placa, filial, departamento, kmPrime, kmRastreador, kmOs, explicacao]) => {
      const resultado = conciliarKm({
        kmAbastecido: kmPrime,
        kmRastreado: kmRastreador,
        kmFaturado: kmOs,
        toleranciaPct: TOLERANCIA_PCT,
      });
      return {
        placa,
        filial,
        departamento,
        kmPrime,
        kmRastreador,
        kmOs,
        resultado,
        maiorDesvioPct: Math.max(0, ...resultado.desvios.map((d) => d.diferencaPct)),
        explicacao,
      };
    },
  ).sort((a, b) => b.maiorDesvioPct - a.maiorDesvioPct);
  const totalSemOs = linhas.reduce(
    (s, l) => s + (l.kmOs === null ? 0 : Math.max(0, l.kmRastreador - l.kmOs)),
    0,
  );
  return {
    periodo: 'novembro/2026',
    linhas,
    resumo: {
      kmRastreados: linhas.reduce((s, l) => s + l.kmRastreador, 0),
      veiculosComDados: linhas.length,
      kmFaturados: linhas.reduce((s, l) => s + (l.kmOs ?? 0), 0),
      kmSemOs: totalSemOs,
      veiculosComDesvio: linhas.filter((l) => l.resultado.status === 'divergente').length,
    },
    totalSemOs,
    valorKm: 2.5,
    toleranciaPct: TOLERANCIA_PCT,
    simulado: true,
  };
}

/** Filtro "só desvios acima da tolerância" (padrão da tela D5). */
export function filtrarConciliacao(
  linhas: LinhaConciliacao[],
  soDesvios: boolean,
  toleranciaPct = TOLERANCIA_PCT,
): LinhaConciliacao[] {
  return soDesvios ? linhas.filter((l) => l.maiorDesvioPct > toleranciaPct) : linhas;
}

/** Cor do selo "maior desvio": acima de 15 % crítico, acima da tolerância atenção. */
export function tomDesvio(pct: number, toleranciaPct = TOLERANCIA_PCT): Tom {
  return pct > 15 ? 'critico' : pct > toleranciaPct ? 'atencao' : 'sucesso';
}

/** Barras do painel lateral: largura em % do maior valor + 5 % de folga. */
export function barrasConciliacao(l: LinhaConciliacao) {
  const max = Math.max(l.kmPrime, l.kmRastreador, l.kmOs ?? 0) * 1.05;
  const pct = (v: number) => Math.round((v / max) * 100);
  return [
    { rotulo: 'Abastecido (Prime, por hodômetro)', km: l.kmPrime, largura: pct(l.kmPrime) },
    { rotulo: 'Rastreado (Mobi7/SigaSul)', km: l.kmRastreador, largura: pct(l.kmRastreador) },
    { rotulo: 'Faturado em OS', km: l.kmOs, largura: l.kmOs === null ? 0 : pct(l.kmOs) },
  ];
}
