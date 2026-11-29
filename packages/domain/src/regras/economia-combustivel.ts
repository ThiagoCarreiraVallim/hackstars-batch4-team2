// Economia potencial de combustível (F11): quanto a frota deixaria de gastar abastecendo nos
// postos mais baratos da rede credenciada, comparando o preço pago com o preço de hoje da rede
// na mesma cidade e combustível.
//
// - Conservadora: litros × max(0, preço pago − p25 da rede na cidade e combustível).
// - Máxima: litros × max(0, preço pago − menor preço da rede na cidade e combustível).
// - Sem preço da rede para a cidade e o combustível: entra no gasto, não na economia.
import type { Combustivel, ProdutoPosto } from '../schemas';

/** Abastecimentos aprovados já agrupados (mesmo mês, empresa, cidade, produto e preço). */
export interface GrupoAbastecimento {
  /** AAAA-MM no fuso de Cuiabá. */
  mes: string;
  empresa: string | null;
  cidade: string | null;
  combustivel: Combustivel;
  /** Produto exato do Prime ("DIESEL S10"...), para separar diesel comum de S10. */
  produtoPrime: string | null;
  /** R$/L pago; null = calcula por valor ÷ litros. */
  precoLitro: number | null;
  litros: number;
  valor: number;
  /** Quantos abastecimentos o grupo soma (cobertura). */
  quantidade: number;
}

/** Último preço de um posto da rede para um produto. */
export interface PrecoRede {
  cidade: string | null;
  produto: ProdutoPosto;
  preco: number;
  posto: string;
}

export interface ReferenciaPreco {
  p25: number;
  minimo: number;
  postoMaisBarato: string;
}

export interface EconomiaKpis {
  gasto: number;
  economiaConservadora: number;
  economiaMaxima: number;
  /** % do gasto (0 a 100, 1 casa). */
  percentualConservadora: number;
  percentualMaxima: number;
}

export interface EconomiaMes {
  mes: string;
  empresa: string;
  gasto: number;
  litros: number;
  economiaConservadora: number;
  economiaMaxima: number;
}

export interface EconomiaCidade {
  cidade: string;
  combustivel: ProdutoPosto;
  litrosMes: number;
  precoMedioPago: number;
  menorPrecoHoje: number | null;
  postoMaisBarato: string | null;
  /** Economia no mês pagando o menor preço da cidade; null = sem preço da rede. */
  economiaMes: number | null;
}

export interface EconomiaCombustivel {
  kpis: EconomiaKpis;
  porMes: EconomiaMes[];
  porCidade: EconomiaCidade[];
  cobertura: { abastecimentosComReferencia: number; total: number };
}

export const SEM_EMPRESA = 'Sem empresa';
export const CIDADE_NAO_INFORMADA = 'Não informada';

const arred = (n: number, casas = 2) => Math.round(n * 10 ** casas) / 10 ** casas;

/** Chave de cidade: sem acento, sem caixa e sem espaço sobrando ("Cuiabá " = "CUIABA"). */
export function chaveCidade(cidade: string | null | undefined): string | null {
  if (!cidade) return null;
  const k = cidade
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return k === '' || k === 'nao informada' ? null : k;
}

/**
 * Produto da rede que corresponde ao abastecimento: diesel com "S10" no produto do Prime vira
 * `diesel_s10`; flex não diz o que entrou no tanque, então fica sem referência (null).
 */
export function produtoDoAbastecimento(
  combustivel: Combustivel,
  produtoPrime: string | null,
): ProdutoPosto | null {
  if (combustivel === 'diesel') {
    return produtoPrime && /s\s*-?\s*10/i.test(produtoPrime) ? 'diesel_s10' : 'diesel';
  }
  if (combustivel === 'flex') return null;
  return combustivel;
}

/** Percentil por interpolação linear (como PERCENTIL.INC do Excel). `p` de 0 a 1. */
export function percentil(valores: number[], p: number): number {
  if (valores.length === 0) throw new Error('percentil de lista vazia');
  const ordenados = [...valores].sort((a, b) => a - b);
  const pos = (ordenados.length - 1) * Math.min(1, Math.max(0, p));
  const baixo = Math.floor(pos);
  const alto = Math.ceil(pos);
  return ordenados[baixo]! + (ordenados[alto]! - ordenados[baixo]!) * (pos - baixo);
}

const chaveRef = (cidade: string, produto: ProdutoPosto) => `${cidade}|${produto}`;

/** p25, mínimo e posto mais barato por cidade e produto. Preço ≤ 0 é ignorado. */
export function referenciasDePreco(precos: PrecoRede[]): Map<string, ReferenciaPreco> {
  const grupos = new Map<string, PrecoRede[]>();
  for (const p of precos) {
    const cidade = chaveCidade(p.cidade);
    if (!cidade || !(p.preco > 0)) continue;
    const k = chaveRef(cidade, p.produto);
    grupos.set(k, [...(grupos.get(k) ?? []), p]);
  }
  const refs = new Map<string, ReferenciaPreco>();
  for (const [k, lista] of grupos) {
    const maisBarato = lista.reduce((a, b) =>
      b.preco < a.preco || (b.preco === a.preco && b.posto.localeCompare(a.posto) < 0) ? b : a,
    );
    refs.set(k, {
      p25: percentil(
        lista.map((l) => l.preco),
        0.25,
      ),
      minimo: maisBarato.preco,
      postoMaisBarato: maisBarato.posto,
    });
  }
  return refs;
}

/** Preço pago por litro do grupo (o do Prime ou valor ÷ litros). */
export function precoPago(g: Pick<GrupoAbastecimento, 'precoLitro' | 'litros' | 'valor'>): number {
  if (g.precoLitro !== null && g.precoLitro > 0) return g.precoLitro;
  return g.litros > 0 ? g.valor / g.litros : 0;
}

/** Economia de um grupo frente à referência; null = sem preço da rede. */
export function economiaDoGrupo(
  g: GrupoAbastecimento,
  ref: ReferenciaPreco | undefined,
): { conservadora: number; maxima: number } | null {
  if (!ref) return null;
  const pago = precoPago(g);
  return {
    conservadora: g.litros * Math.max(0, pago - ref.p25),
    maxima: g.litros * Math.max(0, pago - ref.minimo),
  };
}

function referenciaDo(g: GrupoAbastecimento, refs: Map<string, ReferenciaPreco>) {
  const cidade = chaveCidade(g.cidade);
  const produto = produtoDoAbastecimento(g.combustivel, g.produtoPrime);
  return {
    cidade,
    produto,
    ref: cidade && produto ? refs.get(chaveRef(cidade, produto)) : undefined,
  };
}

const percentual = (parte: number, total: number) =>
  total > 0 ? arred((parte / total) * 100, 1) : 0;

/**
 * Calcula KPIs, série por mês × empresa e a tabela por cidade (só `mesCidade`, o último mês
 * fechado) a partir dos abastecimentos aprovados e dos preços de hoje da rede.
 */
export function calcularEconomiaCombustivel(
  grupos: GrupoAbastecimento[],
  precos: PrecoRede[],
  mesCidade: string | null,
): EconomiaCombustivel {
  const refs = referenciasDePreco(precos);
  let gasto = 0;
  let conservadora = 0;
  let maxima = 0;
  let total = 0;
  let comReferencia = 0;
  const porMes = new Map<string, EconomiaMes>();
  const porCidade = new Map<
    string,
    {
      cidade: string;
      produto: ProdutoPosto;
      litros: number;
      valor: number;
      economia: number;
      ref?: ReferenciaPreco;
    }
  >();

  for (const g of grupos) {
    const { cidade, produto, ref } = referenciaDo(g, refs);
    const economia = economiaDoGrupo(g, ref);
    gasto += g.valor;
    total += g.quantidade;
    if (economia) {
      comReferencia += g.quantidade;
      conservadora += economia.conservadora;
      maxima += economia.maxima;
    }

    const empresa = g.empresa ?? SEM_EMPRESA;
    const km = `${g.mes}|${empresa}`;
    const m = porMes.get(km) ?? {
      mes: g.mes,
      empresa,
      gasto: 0,
      litros: 0,
      economiaConservadora: 0,
      economiaMaxima: 0,
    };
    m.gasto += g.valor;
    m.litros += g.litros;
    m.economiaConservadora += economia?.conservadora ?? 0;
    m.economiaMaxima += economia?.maxima ?? 0;
    porMes.set(km, m);

    if (g.mes === mesCidade && produto) {
      const kc = `${cidade ?? ''}|${produto}`;
      const c = porCidade.get(kc) ?? {
        cidade: g.cidade?.trim() && cidade ? g.cidade.trim() : CIDADE_NAO_INFORMADA,
        produto,
        litros: 0,
        valor: 0,
        economia: 0,
        ref,
      };
      c.litros += g.litros;
      c.valor += g.litros * precoPago(g);
      c.economia += economia?.maxima ?? 0;
      porCidade.set(kc, c);
    }
  }

  return {
    kpis: {
      gasto: arred(gasto),
      economiaConservadora: arred(conservadora),
      economiaMaxima: arred(maxima),
      percentualConservadora: percentual(conservadora, gasto),
      percentualMaxima: percentual(maxima, gasto),
    },
    porMes: [...porMes.values()]
      .sort((a, b) => a.mes.localeCompare(b.mes) || a.empresa.localeCompare(b.empresa))
      .map((m) => ({
        ...m,
        gasto: arred(m.gasto),
        litros: arred(m.litros, 3),
        economiaConservadora: arred(m.economiaConservadora),
        economiaMaxima: arred(m.economiaMaxima),
      })),
    porCidade: [...porCidade.values()]
      .map((c): EconomiaCidade => ({
        cidade: c.cidade,
        combustivel: c.produto,
        litrosMes: arred(c.litros, 3),
        precoMedioPago: c.litros > 0 ? arred(c.valor / c.litros, 3) : 0,
        menorPrecoHoje: c.ref ? c.ref.minimo : null,
        postoMaisBarato: c.ref ? c.ref.postoMaisBarato : null,
        economiaMes: c.ref ? arred(c.economia) : null,
      }))
      .sort(
        (a, b) =>
          (b.economiaMes ?? -1) - (a.economiaMes ?? -1) ||
          b.litrosMes - a.litrosMes ||
          a.cidade.localeCompare(b.cidade),
      ),
    cobertura: { abastecimentosComReferencia: comReferencia, total },
  };
}

/** Mês AAAA-MM anterior. */
function mesAnterior(mes: string): string {
  const [ano, m] = mes.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(ano, m - 2, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * Último mês fechado dentro do período: `ate` se já acabou; senão o mês anterior ao atual.
 * Se ele cair antes de `de` (período só com o mês em andamento), usa `ate`.
 */
export function ultimoMesFechado(de: string, ate: string, mesAtual: string): string {
  const fechado = ate < mesAtual ? ate : mesAnterior(mesAtual);
  return fechado < de ? ate : fechado;
}
