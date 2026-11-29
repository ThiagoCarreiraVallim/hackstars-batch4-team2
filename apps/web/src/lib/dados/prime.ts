// Dados do Prime na tela (mock SIMULADO no formato do export real, docs/DADOS-REAIS.md):
// cadastro do veículo no Prime (unidade, subunidade, vínculo, cartão, saldo), transações com
// status e motivo de bloqueio e a tabela de preços da rede. Mesmo formato do seed de
// packages/db (seed-prime.ts) e da API (/veiculos `prime`, /abastecimentos, /postos).
// Troca futura: API (ADR 0002), mantendo as assinaturas.
import {
  classificarBloqueioPrime,
  type BloqueioPrime,
  type Combustivel,
  type ProdutoPosto,
  type VinculoPrime,
} from '@frota/domain';
import type { Tom } from '@frota/ui';
import { AGORA } from './__fixtures__/frota';
import { POSTOS_REDE, type PostoRede } from './__fixtures__/postos';

export interface VeiculoParaPrime {
  id: string;
  placa: string;
  filial: string;
  departamento: string;
  contrato: string;
  kmAtual: number;
  modelo: string;
}

export interface CadastroPrime {
  codigo: number;
  unidade: string;
  subunidade: string;
  vinculo: VinculoPrime | null;
  cartaoFinal: string;
  saldoContratado: number | null;
  saldoRestante: number | null;
  atualizadoEm: Date;
}

export interface TransacaoPrime {
  id: string;
  ocorridoEm: Date;
  posto: string;
  cidade: string;
  produto: string;
  litros: number;
  valor: number;
  precoLitro: number;
  km: number;
  aprovada: boolean;
  /** Rótulo do motivo (classificarBloqueioPrime) e o texto cortado do Prime. */
  motivo: string | null;
  mensagemPrime: string | null;
  codigoBloqueio: BloqueioPrime | null;
}

export const VINCULO_ROTULOS: Record<VinculoPrime, string> = {
  proprio: 'Próprio',
  locado: 'Locado',
  emprestado: 'Emprestado',
};

export const PRODUTO_ROTULOS: Record<ProdutoPosto, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel S500',
  diesel_s10: 'Diesel S10',
};

export function tomTransacao(t: Pick<TransacaoPrime, 'aprovada'>): { rotulo: string; tom: Tom } {
  return t.aprovada ? { rotulo: 'OK', tom: 'sucesso' } : { rotulo: 'Bloqueada', tom: 'critico' };
}

/** Hash simples e estável (só para gerar mock determinístico). */
function semente(texto: string): () => number {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), h | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PREPOSICOES = new Set(['do', 'da', 'dos', 'das', 'de']);
/** Mesma regra do seed: "Lucas do Rio Verde" → LRV01, "Sinop" → SIN01. */
export function unidadeDaCidade(cidade: string): string {
  const p = cidade
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter((x) => !PREPOSICOES.has(x.toLowerCase()));
  return `${(p.length > 1 ? p.map((x) => x[0]).join('') : p[0]!.slice(0, 3)).toUpperCase()}01`;
}

const DEPTO_PRIME: Record<string, string> = {
  servicos: 'SERVICOS',
  comercial: 'COMERCIAL',
  pecas: 'PECAS',
  administrativo: 'CORPORATIVO',
};

export function cadastroPrime(v: VeiculoParaPrime, indice: number): CadastroPrime {
  const r = semente(v.id);
  const unidade = unidadeDaCidade(v.filial);
  const comSaldo = indice % 3 === 0;
  return {
    codigo: indice + 1,
    unidade,
    subunidade: `${unidade} - ${DEPTO_PRIME[v.departamento] ?? 'SERVICOS'}`,
    vinculo: v.contrato === 'proprio' ? 'proprio' : 'locado',
    cartaoFinal: String(1000 + Math.floor(r() * 9000)),
    saldoContratado: comSaldo ? 800 : null,
    saldoRestante: comSaldo ? Math.round(r() * 80_000) / 100 : null,
    atualizadoEm: new Date(AGORA.getTime() - 12 * 60_000),
  };
}

const MOTIVOS_PRIME = [
  'Media/Km Veiculo em Restr',
  'Condutor nao autorizado p',
  'Combustivel nao autorizad',
  'Venda Cancelada',
  'Capacidade do tanque exce',
];

/** Últimas transações do veículo no Prime (mais recente primeiro). */
export function transacoesPrime(
  v: VeiculoParaPrime,
  combustivel: Combustivel | null = null,
  quantas = 8,
): TransacaoPrime[] {
  const r = semente(`${v.id}-abast`);
  const diesel = combustivel === 'diesel' || /hilux|s10|ranger|l200|amarok|toro/i.test(v.modelo);
  const postosDaCidade = POSTOS_REDE.filter((p) => p.cidade === v.filial);
  const postos = postosDaCidade.length ? postosDaCidade : POSTOS_REDE;
  let km = v.kmAtual;
  return Array.from({ length: quantas }, (_, i) => {
    const posto = postos[Math.floor(r() * postos.length)]!;
    const produto = diesel ? 'DIESEL S10' : r() < 0.3 ? 'ALCOOL' : 'GASOLINA';
    const precoLitro =
      Math.round((diesel ? 6.19 : produto === 'ALCOOL' ? 4.59 : 6.39) * 1000) / 1000;
    const litros = Math.round((25 + r() * 40) * 100) / 100;
    const bloqueada = i === 2 || r() < 0.1;
    const mensagem = bloqueada ? MOTIVOS_PRIME[Math.floor(r() * MOTIVOS_PRIME.length)]! : null;
    const bloqueio = classificarBloqueioPrime(mensagem);
    const t: TransacaoPrime = {
      id: `${v.id}-t${i}`,
      ocorridoEm: new Date(AGORA.getTime() - (i * 3.5 + r()) * 86_400_000),
      posto: posto.nome,
      cidade: posto.cidade,
      produto,
      litros,
      valor: Math.round(litros * precoLitro * 100) / 100,
      precoLitro,
      km,
      aprovada: !bloqueada,
      motivo: bloqueio?.rotulo ?? null,
      mensagemPrime: mensagem,
      codigoBloqueio: bloqueio?.codigo ?? null,
    };
    if (!bloqueada) km -= Math.round(250 + r() * 300);
    return t;
  });
}

export interface FiltroPrecos {
  produto?: string;
  cidade?: string;
}

export interface LinhaPrecoRede extends PostoRede {
  /** Preço do produto filtrado (para ordenar); null = não vende. */
  precoFiltro: number | null;
}

export const CIDADES_REDE = [...new Set(POSTOS_REDE.map((p) => p.cidade))].sort((a, b) =>
  a.localeCompare(b, 'pt-BR'),
);

/** Tabela "Preços da Rede": com produto, do mais barato ao mais caro. */
export async function listarPrecosRede(filtro: FiltroPrecos = {}): Promise<LinhaPrecoRede[]> {
  const produto =
    filtro.produto && filtro.produto in PRODUTO_ROTULOS ? (filtro.produto as ProdutoPosto) : null;
  return POSTOS_REDE.filter((p) => !filtro.cidade || p.cidade === filtro.cidade)
    .map((p) => ({ ...p, precoFiltro: produto ? (p.precos[produto] ?? null) : null }))
    .filter((p) => !produto || p.precoFiltro !== null)
    .sort((a, b) =>
      produto
        ? a.precoFiltro! - b.precoFiltro!
        : a.cidade.localeCompare(b.cidade, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'),
    );
}
