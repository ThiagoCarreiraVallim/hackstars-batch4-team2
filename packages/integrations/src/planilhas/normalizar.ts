// Normalização dos textos livres das planilhas do cliente (caixa, acento, abreviações).
// Tabelas pequenas e explícitas: grafia nova = linha nova aqui + teste.
import {
  UNIDADES_INEXISTENTES,
  type ContratoTipo,
  type DepartamentoCodigo,
  type EmpresaCodigo,
} from '@frota/domain';
import type { Celula } from './xlsx';

/** "  Serviços  CORPORATIVO " → "servicos corporativo". */
export function chave(valor: Celula | undefined): string {
  if (valor === null || valor === undefined) return '';
  return String(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function texto(valor: Celula | undefined): string {
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor).replace(/\s+/g, ' ').trim();
}

/** Cidades das filiais (planilha "Relação de veículos"); a chave é o nome normalizado. */
export const CIDADES: Record<string, string> = {
  sorriso: 'Sorriso',
  sinop: 'Sinop',
  'lucas do rio verde': 'Lucas do Rio Verde',
  lrv: 'Lucas do Rio Verde',
  'nova mutum': 'Nova Mutum',
  'alta floresta': 'Alta Floresta',
  matupa: 'Matupá',
  tapurah: 'Tapurah',
  'ipiranga do norte': 'Ipiranga do Norte',
};

export function normalizarCidade(valor: string): string | null {
  return CIDADES[chave(valor)] ?? null;
}

/** null = sem departamento fixo. */
const DEPARTAMENTOS: Record<string, DepartamentoCodigo | null> = {
  servicos: 'servicos',
  servico: 'servicos',
  comercial: 'comercial',
  pecas: 'pecas',
  oficina: 'oficina',
  corporativo: 'corporativo',
  'corporativo adm': 'corporativo',
  'servicos corporativo': 'corporativo',
  administrativo: 'administrativo',
  adm: 'administrativo',
  // o cliente trata o setor Diretoria como Administrativo (29/11)
  diretoria: 'administrativo',
  estoque: 'estoque',
  consorcio: 'consorcio',
  'sem departamento fixo': null,
  'sem departamento': null,
  '': null,
};

/** `undefined` = departamento desconhecido (vira erro na prévia). */
export function normalizarDepartamento(valor: string): DepartamentoCodigo | null | undefined {
  const k = chave(valor);
  return k in DEPARTAMENTOS ? DEPARTAMENTOS[k] : undefined;
}

/**
 * Código da unidade: primeiro bloco antes de espaço ou hífen, maiúsculo.
 * "X01 - SERVICOS", "x01  servicos" e "X01-SERV" → "X01". Vazio → "".
 */
export function codigoUnidade(unidade: string): string {
  return texto(unidade)
    .replace(/^[\s\-–]+/, '')
    .split(/[\s\-–]+/)[0]!
    .toUpperCase();
}

/**
 * Unidades que não existem (decisão do cliente; a lista fica em @frota/domain): linha com uma
 * delas é ignorada com aviso.
 */
export const CODIGOS_UNIDADE_INEXISTENTE: ReadonlySet<string> = new Set(UNIDADES_INEXISTENTES);

/** "Locação das Americas", "Trans America", "Alugada (TransAmerica)", "Propia"... */
export function normalizarContrato(valor: string): ContratoTipo | null {
  const k = chave(valor).replace(/[^a-z ]/g, ' ');
  const junto = k.replace(/\s+/g, '');
  if (junto.includes('transamerica')) return 'transamerica';
  if (junto.includes('americas') || junto.includes('locacaodasamerica')) return 'locacao_americas';
  if (junto.includes('localiza')) return 'localiza';
  if (/^(propri|propia|proprio)/.test(junto)) return 'proprio';
  return null;
}

export function normalizarEmpresa(nomeAba: string): EmpresaCodigo | null {
  const k = chave(nomeAba).replace(/[^a-z]/g, '');
  if (k.includes('amazonia')) return 'amazonia';
  if (k.includes('araguaia')) return 'araguaia';
  if (k.includes('tratormaq')) return 'tratormaq';
  return null;
}

const EPOCA_EXCEL_MS = Date.UTC(1899, 11, 30);

/**
 * Data de célula: Date do Excel, número serial do Excel, "dd/mm/aaaa" ou "aaaa-mm-dd".
 * Devolve o dia (00:00 UTC). 0 ou vazio = sem data (`null`); inválido = `undefined`.
 */
export function parseDataPlanilha(valor: Celula | undefined): Date | null | undefined {
  if (valor === null || valor === undefined || valor === '' || valor === 0) return null;
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return undefined;
    return new Date(Date.UTC(valor.getUTCFullYear(), valor.getUTCMonth(), valor.getUTCDate()));
  }
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || valor < 0) return undefined;
    const d = new Date(EPOCA_EXCEL_MS + Math.floor(valor) * 86_400_000);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  const v = String(valor).trim();
  if (v === '0' || v === '') return null;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  const [a, m, d] = br ? [br[3], br[2], br[1]] : iso ? [iso[1], iso[2], iso[3]] : [];
  if (!a) return undefined;
  const data = new Date(Date.UTC(Number(a), Number(m) - 1, Number(d)));
  return data.getUTCMonth() === Number(m) - 1 ? data : undefined;
}

/** Valor em reais: número da célula, "1.234,56", "R$ 1.234,56" ou "1234.56". */
export function parseValorPlanilha(valor: Celula | undefined): number | null | undefined {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : undefined;
  if (typeof valor !== 'string') return undefined;
  let v = valor.replace(/R\$/i, '').replace(/\s/g, '');
  if (v === '' || v === '-') return null;
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : undefined;
}
