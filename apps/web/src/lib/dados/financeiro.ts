// Fechamento mensal (F05) e conciliação de km (F06). Mock com dados SIMULADOS. A conciliação
// usa a regra pura de @frota/domain, como o backend fará. O hash dos arquivos do pacote é
// SHA-256 de verdade (do conteúdo simulado), para a verificação por QR (R5).
// Troca futura: GET /fechamentos/2026-11, GET /fechamentos/2026-11/filiais/:filial e
// GET /conciliacao?mes=2026-11.
import { createHash } from 'node:crypto';
import { conciliarKm, type ResultadoConciliacao } from '@frota/domain';
import type { Tom } from '@frota/ui';
import { listarVeiculos } from './veiculos';

export type SituacaoFilialFechamento = 'pronto' | 'divergencia' | 'falta_nf';

export const SITUACAO_FECHAMENTO: Record<SituacaoFilialFechamento, { rotulo: string; tom: Tom }> = {
  pronto: { rotulo: 'Pronto', tom: 'sucesso' },
  divergencia: { rotulo: 'Divergência', tom: 'atencao' },
  falta_nf: { rotulo: 'Falta NF', tom: 'critico' },
};

export interface FilialFechamento {
  filial: string;
  xml: number;
  pdf: number;
  total: number;
  situacao: SituacaoFilialFechamento;
}

export interface Fechamento {
  mes: string;
  totalFiliais: number;
  totalDocumentos: number;
  tempoAteAgora: string;
  etapas: { rotulo: string; estado: 'feita' | 'atual' | 'pendente' }[];
  contadores: { xml: number; pdf: number };
  /** Filiais mostradas na tabela (as 12 com mais documentos). */
  filiais: FilialFechamento[];
  resumoFiliais: Record<SituacaoFilialFechamento, number>;
  simulado: true;
}

export type MetodoDocumento = 'xml' | 'pdf' | 'api';

export const METODO_DOCUMENTO: Record<MetodoDocumento, { rotulo: string; tom: Tom }> = {
  xml: { rotulo: 'XML NF-e · sem IA', tom: 'info' },
  pdf: { rotulo: 'PDF · IA · revisar', tom: 'ia' },
  api: { rotulo: 'Prime API', tom: 'neutro' },
};

export interface DocumentoFechamento {
  id: string;
  titulo: string;
  metodo: MetodoDocumento;
  valor: number | null;
  meta: string;
  conferencia: { tom: Tom; texto: string };
}

export interface RateioLinha {
  placa: string;
  centroCusto: string;
  valor: number;
}

export interface ArquivoPacote {
  nome: string;
  /** SHA-256 em hex (64 caracteres). */
  sha256: string;
}

export interface FechamentoFilial {
  filial: string;
  situacao: SituacaoFilialFechamento;
  documentos: DocumentoFechamento[];
  rateio: { de: string; linhas: RateioLinha[] };
  pacote: {
    arquivos: ArquivoPacote[];
    assinadoEm: string;
    assinadoPor: string;
    verificacaoUrl: string;
  };
  simulado: true;
}

const FILIAIS_FECHAMENTO: FilialFechamento[] = (
  [
    ['Sinop', 6, 2, 48_210.4, 'pronto'],
    ['Sorriso', 4, 2, 39_882.15, 'divergencia'],
    ['Lucas do Rio Verde', 3, 2, 36_104.9, 'pronto'],
    ['Nova Mutum', 3, 1, 31_770, 'pronto'],
    ['Tapurah', 2, 1, 18_395.62, 'pronto'],
    ['Alta Floresta', 2, 2, 27_540.18, 'falta_nf'],
    ['Matupá', 2, 1, 16_902.44, 'pronto'],
    ['Porto dos Gaúchos', 2, 1, 12_618.7, 'divergencia'],
    ['Querência', 2, 1, 14_230.05, 'pronto'],
    ['Campo Novo do Parecis', 3, 1, 22_811.33, 'pronto'],
    ['Primavera do Leste', 3, 1, 25_406.8, 'pronto'],
    ['Rondonópolis', 4, 2, 41_008.12, 'pronto'],
  ] as const
).map(([filial, xml, pdf, total, situacao]) => ({ filial, xml, pdf, total, situacao }));

/** Hash SHA-256 (hex) de um texto. */
export function sha256(texto: string): string {
  return createHash('sha256').update(texto).digest('hex');
}

/** "3f9a…c21e": começo e fim do hash, para caber na tela (o completo vai no title). */
export function hashCurto(hex: string): string {
  return `${hex.slice(0, 4)}…${hex.slice(-4)}`;
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

export async function obterFechamento(): Promise<Fechamento> {
  return {
    mes: 'novembro/2026',
    totalFiliais: 20,
    totalDocumentos: 64,
    tempoAteAgora: '9 min',
    etapas: [
      { rotulo: '1 · Coletar e ler', estado: 'feita' },
      { rotulo: '2 · Revisar divergências', estado: 'atual' },
      { rotulo: '3 · Assinar e enviar', estado: 'pendente' },
    ],
    contadores: { xml: 41, pdf: 23 },
    filiais: FILIAIS_FECHAMENTO,
    // As 20 filiais: 17 prontas, 2 com divergência, 1 sem NF (12 aparecem na tabela).
    resumoFiliais: { pronto: 17, divergencia: 2, falta_nf: 1 },
    simulado: true,
  };
}

const conf = (tom: Tom, texto: string) => ({ tom, texto });

function documentosDa(f: FilialFechamento): DocumentoFechamento[] {
  if (f.situacao === 'divergencia')
    return [
      {
        id: 'nfe-posto',
        titulo: `NF-e 55123 · Posto Trevo ${f.filial}`,
        metodo: 'xml',
        valor: 10_942.15,
        meta: 'CNPJ 08.412.773/0001-05 · emitida 30/11 · chave de acesso com dígito válido',
        conferencia: conf('atencao', 'Prime soma R$ 640,00 a mais: 2 abastecimentos sem NF'),
      },
      {
        id: 'prime',
        titulo: 'Relatório de combustível',
        metodo: 'api',
        valor: 11_582.15,
        meta: '214 abastecimentos · 01/11 a 30/11',
        conferencia: conf('atencao', 'R$ 640,00 acima da NF do posto · pedir NF complementar'),
      },
      {
        id: 'nfe-pecas',
        titulo: `NF-e 9871 · Auto Peças ${f.filial}`,
        metodo: 'xml',
        valor: 1_312.4,
        meta: 'CNPJ 21.334.908/0001-71 · 3 itens: pastilhas, filtro, palheta',
        conferencia: conf('sucesso', 'Rateada sozinha em 2 centros de custo'),
      },
      {
        id: 'fatura',
        titulo: 'Fatura Localiza 11/2026',
        metodo: 'pdf',
        valor: 18_420,
        meta: 'portal da Localiza · 6 veículos · competência 11/2026',
        conferencia: conf('sucesso', 'Confere com o contrato · revisada por Ana às 14:02'),
      },
    ];
  if (f.situacao === 'falta_nf')
    return [
      {
        id: 'fatura-transamerica',
        titulo: 'Fatura Transamérica 11/2026',
        metodo: 'pdf',
        valor: 4_920,
        meta: 'PDF por e-mail · 2 veículos · competência 11/2026',
        conferencia: conf('critico', 'NF-e correspondente não encontrada · cobrar da Transamérica'),
      },
      {
        id: 'fatura',
        titulo: 'Fatura Localiza 11/2026',
        metodo: 'pdf',
        valor: 14_100,
        meta: 'portal da Localiza · 5 veículos',
        conferencia: conf('sucesso', 'Confere com o contrato'),
      },
      {
        id: 'nfe-posto',
        titulo: 'NF-e 31208 · Posto Rota Norte',
        metodo: 'xml',
        valor: 8_520.18,
        meta: 'CNPJ 17.905.226/0001-38 · emitida 30/11',
        conferencia: conf('sucesso', 'Confere com o Prime'),
      },
      {
        id: 'prime',
        titulo: 'Relatório de combustível',
        metodo: 'api',
        valor: 8_520.18,
        meta: '161 abastecimentos',
        conferencia: conf('sucesso', 'Confere com a NF do posto'),
      },
    ];
  const combustivel = Math.round(f.total * 0.42 * 100) / 100;
  return [
    {
      id: 'nfe-posto',
      titulo: `Notas fiscais de combustível (${f.xml - 1})`,
      metodo: 'xml',
      valor: combustivel,
      meta: 'XML importado · chaves verificadas',
      conferencia: conf('sucesso', 'Batem com o relatório do Prime'),
    },
    {
      id: 'prime',
      titulo: 'Relatório de combustível',
      metodo: 'api',
      valor: combustivel,
      meta: 'API · mês completo',
      conferencia: conf('sucesso', 'Sem abastecimento fora da regra'),
    },
    {
      id: 'fatura',
      titulo: 'Fatura da locadora',
      metodo: 'pdf',
      valor: Math.round((f.total - combustivel) * 100) / 100,
      meta: 'PDF lido por IA e revisado',
      conferencia: conf('sucesso', 'Confere com o contrato'),
    },
  ];
}

/** Rateio da NF-e de peças entre os veículos da filial (centro de custo = depto · filial). */
async function rateioDa(f: FilialFechamento): Promise<FechamentoFilial['rateio']> {
  const doc = f.situacao === 'falta_nf' ? 8_520.18 : f.situacao === 'divergencia' ? 1_312.4 : 960;
  const nf =
    f.situacao === 'falta_nf'
      ? 'NF-e 31208'
      : f.situacao === 'divergencia'
        ? 'NF-e 9871'
        : 'NF-e de peças';
  const veiculos = (await listarVeiculos()).filter((v) => v.filial === f.filial).slice(0, 2);
  const parte = Math.round(doc * 0.64 * 100) / 100;
  return {
    de: `${nf} · ${doc.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')}`,
    linhas: veiculos.map((v, i) => ({
      placa: v.placa,
      centroCusto: `${v.departamentoNome} · ${f.filial}`,
      valor: i === 0 ? parte : Math.round((doc - parte) * 100) / 100,
    })),
  };
}

/** Detalhe de uma filial: documentos, rateio e pacote verificável. */
export async function obterFechamentoFilial(filial: string): Promise<FechamentoFilial | null> {
  const f = FILIAIS_FECHAMENTO.find((x) => x.filial === filial);
  if (!f) return null;
  const s = slug(f.filial);
  const nomes = [
    `indice-${s}-11-2026.pdf`,
    ...documentosDa(f).map(
      (d) =>
        `${d.id}-${s}-11-2026.${d.metodo === 'pdf' ? 'pdf' : d.metodo === 'xml' ? 'xml' : 'csv'}`,
    ),
  ];
  return {
    filial: f.filial,
    situacao: f.situacao,
    documentos: documentosDa(f),
    rateio: await rateioDa(f),
    pacote: {
      arquivos: nomes.map((nome) => ({ nome, sha256: sha256(`frota360|${nome}|simulado`) })),
      assinadoEm: '28/11 14:12',
      assinadoPor: 'Ana Ribeiro (gestao_frota)',
      verificacaoUrl: `/fechamento?filial=${encodeURIComponent(f.filial)}&verificar=ok`,
    },
    simulado: true,
  };
}

/** Confere um arquivo contra o hash registrado na assinatura. */
export function conferirHash(registrado: string, conteudo: string): boolean {
  return sha256(conteudo) === registrado;
}

/** Demonstração da verificação: o original confere; o "alterado" (1 byte a mais) não. */
export function verificarArquivoDemo(a: ArquivoPacote, alterado: boolean): boolean {
  return conferirHash(a.sha256, `frota360|${a.nome}|simulado${alterado ? ' ' : ''}`);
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
