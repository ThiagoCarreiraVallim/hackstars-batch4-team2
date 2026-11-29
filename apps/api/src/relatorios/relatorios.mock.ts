// Gerador determinístico dos relatórios fictícios: mesmo período e filial, mesmos números.
import {
  PERIODOS,
  type Bloqueio,
  type LinhaFilial,
  type Periodo,
  type Tom,
  type Totais,
} from './relatorios.schema';

export const META_CHECKLIST = 0.9;
export const META_CUSTO_KM = 1.55;
/** Instante fixo da demo. */
export const AGORA = new Date('2026-11-28T14:05:00-04:00');
const DIA_MS = 86_400_000;

/** [cidade, veículos] */
export const FILIAIS: readonly (readonly [string, number])[] = [
  ['Sinop', 14],
  ['Sorriso', 12],
  ['Lucas do Rio Verde', 11],
  ['Nova Mutum', 9],
  ['Tapurah', 6],
  ['Alta Floresta', 7],
  ['Matupá', 5],
  ['Porto dos Gaúchos', 4],
  ['Cuiabá', 10],
  ['Rondonópolis', 8],
  ['Primavera do Leste', 7],
  ['Campo Verde', 5],
  ['Tangará da Serra', 5],
  ['Campo Novo do Parecis', 5],
  ['Diamantino', 4],
  ['Sapezal', 4],
  ['Querência', 4],
  ['Juína', 4],
  ['Canarana', 3],
  ['Colíder', 3],
];

const MOTIVOS = [
  'Checklist semanal vencido',
  'Checklist semanal vencido',
  'Checklist semanal vencido',
  'Revisão preventiva vencida',
  'CRLV/licenciamento vencido',
  'Multa sem condutor indicado',
] as const;
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Número pseudoaleatório estável (0..1) a partir de um texto. */
export function ruido(semente: string): number {
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) {
    h ^= semente.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return ((h >>> 0) % 100_000) / 100_000;
}

export const diasDoPeriodo = (p: Periodo) => PERIODOS.find((x) => x.id === p)!.dias;

export function tomMeta(pct: number): Tom {
  if (pct <= 1) return 'sucesso';
  return pct <= 1.1 ? 'atencao' : 'critico';
}

function placaFicticia(semente: string): string {
  const l = (i: number) => LETRAS[Math.floor(ruido(`${semente}L${i}`) * LETRAS.length)]!;
  const n = (i: number) => Math.floor(ruido(`${semente}N${i}`) * 10);
  return `${l(0)}${l(1)}${l(2)}${n(0)}${LETRAS[Math.floor(ruido(`${semente}M`) * 10)]}${n(1)}${n(2)}`;
}

export function linhaFilial(filial: string, veiculos: number, periodo: Periodo): LinhaFilial {
  const dias = diasDoPeriodo(periodo);
  const r = (k: string) => ruido(`${periodo}|${filial}|${k}`);
  const combustivel = Math.round(veiculos * dias * (38 + r('c') * 30));
  const manutencao = Math.round(veiculos * dias * (9 + r('m') * 22));
  const locacao = Math.round(veiculos * dias * (22 + r('l') * 8));
  const gasto = combustivel + manutencao + locacao;
  const meta = Math.round(gasto / (0.86 + r('meta') * 0.3));
  const km = Math.round(veiculos * dias * (55 + r('km') * 45));
  const checklistEmDia = Math.min(1, 0.72 + r('chk') * 0.27);
  return {
    filial,
    veiculos,
    combustivel,
    manutencao,
    locacao,
    gasto,
    meta,
    pctMeta: gasto / meta,
    km,
    custoKm: gasto / km,
    metaCustoKm: META_CUSTO_KM,
    checklistEmDia,
    bloqueios: Math.round(veiculos * (dias / 30) * (1 - checklistEmDia) * 0.8 * (0.5 + r('b'))),
    tom: tomMeta(gasto / meta),
  };
}

/** Linhas por filial, da que mais gastou para a que menos gastou. */
export function gerarLinhas(periodo: Periodo, filial?: string): LinhaFilial[] {
  return FILIAIS.filter(([cidade]) => !filial || cidade === filial)
    .map(([cidade, veiculos]) => linhaFilial(cidade, veiculos, periodo))
    .sort((a, b) => b.gasto - a.gasto);
}

export function somar(linhas: LinhaFilial[]): Totais {
  const s = (f: (l: LinhaFilial) => number) => linhas.reduce((t, l) => t + f(l), 0);
  const gasto = s((l) => l.gasto);
  const meta = s((l) => l.meta);
  const km = s((l) => l.km);
  const veiculos = s((l) => l.veiculos);
  return {
    combustivel: s((l) => l.combustivel),
    manutencao: s((l) => l.manutencao),
    locacao: s((l) => l.locacao),
    gasto,
    meta,
    pctMeta: meta ? gasto / meta : 0,
    km,
    custoKm: km ? gasto / km : 0,
    metaCustoKm: META_CUSTO_KM,
    checklistEmDia: veiculos ? s((l) => l.checklistEmDia * l.veiculos) / veiculos : 0,
    veiculos,
  };
}

/** Gasto em 6 faixas de tempo, do mais antigo ao mais recente; a soma fecha com o total. */
export function gerarSerie(total: Totais, periodo: Periodo) {
  const dias = diasDoPeriodo(periodo);
  const pesos = Array.from({ length: 6 }, (_, i) => 0.8 + ruido(`${periodo}|serie|${i}`) * 0.4);
  const soma = pesos.reduce((a, b) => a + b, 0);
  return pesos.map((p, i) => {
    const fim = new Date(AGORA.getTime() - (5 - i) * (dias / 6) * DIA_MS);
    const f = p / soma;
    return {
      ate: fim.toISOString().slice(0, 10),
      combustivel: Math.round(total.combustivel * f),
      manutencao: Math.round(total.manutencao * f),
      locacao: Math.round(total.locacao * f),
    };
  });
}

export function gerarBloqueios(linhas: LinhaFilial[], periodo: Periodo): Bloqueio[] {
  const dias = diasDoPeriodo(periodo);
  const lista: Bloqueio[] = [];
  for (const l of linhas) {
    for (let i = 0; i < l.bloqueios; i++) {
      const s = `${periodo}|${l.filial}|bloq${i}`;
      const inicio = new Date(AGORA.getTime() - ruido(`${s}|t`) * dias * DIA_MS);
      const fim = new Date(inicio.getTime() + (2 + ruido(`${s}|d`) * 46) * 3_600_000);
      const aberto = fim > AGORA;
      lista.push({
        id: s,
        placa: placaFicticia(s),
        filial: l.filial,
        motivo: MOTIVOS[Math.floor(ruido(`${s}|m`) * MOTIVOS.length)]!,
        bloqueadoEm: inicio.toISOString(),
        liberadoEm: aberto ? null : fim.toISOString(),
        horas: Math.round(((aberto ? AGORA : fim).getTime() - inicio.getTime()) / 360_000) / 10,
      });
    }
  }
  return lista.sort((a, b) => b.bloqueadoEm.localeCompare(a.bloqueadoEm));
}
