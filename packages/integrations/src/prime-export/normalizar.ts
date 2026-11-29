// Normalização dos campos do export do Prime (JSON do RPA, mesmas colunas do .xlsx).
// O Prime manda número com vírgula decimal em texto ("123,45"), km em texto, data
// dd/mm/aaaa sem fuso (Mato Grosso), placa nos formatos AAA-9999 e AAA9A99,
// "INDISPONIVEL" no lugar de vazio e 01/01/2300 como "sem data".
// Mensagens de erro nunca repetem o valor do campo (pode ser dado pessoal): só o nome dele.
import {
  PLACA_REGEX,
  normalizarPlaca,
  type AbastecimentoStatus,
  type Combustivel,
  type DepartamentoCodigo,
  type ProdutoPosto,
  type VeiculoTipo,
  type VinculoPrime,
} from '@frota/domain';
import type { ErroImportacao, ResultadoImportacao } from '../csv/telemetria';
import { FUSO_MT } from '../csv/telemetria';
import { normalizarDepartamento } from '../planilhas/normalizar';

export interface AvisoPrime {
  linha: number;
  mensagem: string;
}

/** Resultado de cada leitor: válidos, erros por linha (não gravar) e avisos (gravado assim). */
export interface ResultadoPrime<T> extends ResultadoImportacao<T> {
  erros: ErroImportacao[];
  avisos: AvisoPrime[];
}

export type LinhaBruta = Record<string, unknown>;

/** Sem acento, minúsculo, espaços simples. */
export function chaveTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Nome de coluna comparável: "DATA ATUALIZAÇÃO POSTO" ~ "data_atualizacao_posto". */
export function chaveColuna(nome: string): string {
  return chaveTexto(nome).replace(/[^a-z0-9]/g, '');
}

const NULOS = new Set(['', '-', 'indisponivel', 'null', 'none', 'nan', 'undefined', '--']);

/** Texto limpo; vazio, "-", "INDISPONIVEL" e afins viram null. */
export function textoPrime(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? String(valor) : null;
  if (typeof valor === 'boolean') return String(valor);
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString();
  if (typeof valor !== 'string') return null;
  const t = valor.replace(/\s+/g, ' ').trim();
  return NULOS.has(chaveTexto(t)) ? null : t;
}

/**
 * Número: aceita number, "1.234,56", "12,5", "6,29000000000001" e "1234.56".
 * null = vazio/INDISPONIVEL; undefined = não é número.
 */
export function numeroPrime(valor: unknown): number | null | undefined {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : undefined;
  const t = textoPrime(valor);
  if (t === null) return null;
  let v = t.replace(/\s/g, '').replace(/^R\$/i, '');
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : undefined;
}

/** Inteiro (km, códigos). Aceita "123456" e 123456.0; decimal ou texto = undefined. */
export function inteiroPrime(valor: unknown): number | null | undefined {
  const n = numeroPrime(valor);
  if (n === null || n === undefined) return n;
  return Number.isInteger(n) ? n : undefined;
}

/** Datas a partir deste ano são marcador de "sem data" do Prime (01/01/2300). */
const ANO_SENTINELA = 2200;
const DATA_BR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/;

function partesData(valor: unknown) {
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return undefined;
    return {
      a: valor.getUTCFullYear(),
      m: valor.getUTCMonth() + 1,
      d: valor.getUTCDate(),
      h: valor.getUTCHours(),
      min: valor.getUTCMinutes(),
      s: valor.getUTCSeconds(),
    };
  }
  const t = textoPrime(valor);
  if (t === null) return null;
  const br = DATA_BR.exec(t);
  const iso = br ? null : DATA_ISO.exec(t);
  const p = br
    ? { a: br[3], m: br[2], d: br[1], h: br[4], min: br[5], s: br[6] }
    : iso
      ? { a: iso[1], m: iso[2], d: iso[3], h: iso[4], min: iso[5], s: iso[6] }
      : null;
  if (!p) return undefined;
  return {
    a: Number(p.a),
    m: Number(p.m),
    d: Number(p.d),
    h: Number(p.h ?? 0),
    min: Number(p.min ?? 0),
    s: Number(p.s ?? 0),
  };
}

function dataValida(p: { a: number; m: number; d: number; h: number; min: number; s: number }) {
  const t = new Date(Date.UTC(p.a, p.m - 1, p.d));
  return (
    t.getUTCMonth() === p.m - 1 && t.getUTCDate() === p.d && p.h < 24 && p.min < 60 && p.s < 60
  );
}

/**
 * Data e hora no fuso de MT: "dd/mm/aaaa[ hh:mm[:ss]]" ou ISO sem fuso.
 * null = vazio ou 01/01/2300 (sem data); undefined = inválida.
 */
export function dataHoraPrime(valor: unknown): Date | null | undefined {
  const p = partesData(valor);
  if (!p) return p;
  if (!dataValida(p)) return undefined;
  if (p.a >= ANO_SENTINELA || p.a < 1900) return null;
  const dois = (n: number) => String(n).padStart(2, '0');
  return new Date(
    `${p.a}-${dois(p.m)}-${dois(p.d)}T${dois(p.h)}:${dois(p.min)}:${dois(p.s)}${FUSO_MT}`,
  );
}

/** Só o dia (coluna `date`): meio-dia UTC, para não virar o dia anterior em nenhum fuso. */
export function diaPrime(valor: unknown): Date | null | undefined {
  const p = partesData(valor);
  if (!p) return p;
  if (!dataValida({ ...p, h: 0, min: 0, s: 0 })) return undefined;
  if (p.a >= ANO_SENTINELA || p.a < 1900) return null;
  return new Date(Date.UTC(p.a, p.m - 1, p.d, 12));
}

/** "AAA-9999" ou "aaa9a99" → "AAA9999"/"AAA9A99"; undefined = placa inválida. */
export function placaPrime(valor: unknown): string | undefined {
  const t = textoPrime(valor);
  if (!t) return undefined;
  const p = normalizarPlaca(t);
  return PLACA_REGEX.test(p) ? p : undefined;
}

export function digitosPrime(valor: unknown): string | null {
  const t = textoPrime(valor);
  if (t === null) return null;
  const d = t.replace(/\D/g, '');
  return d.length > 0 ? d : null;
}

/** CPF com 11 dígitos (zeros à esquerda completados); null = ausente; undefined = inválido. */
export function cpfPrime(valor: unknown): string | null | undefined {
  const d = digitosPrime(valor);
  if (d === null || /^0+$/.test(d)) return null;
  if (d.length > 11) return undefined;
  return d.padStart(11, '0');
}

/** CNH com 11 dígitos (o Prime às vezes perde os zeros à esquerda). */
export function cnhPrime(valor: unknown): string | null | undefined {
  return cpfPrime(valor);
}

/** Cartão: só os 4 últimos dígitos saem daqui; o número completo nunca é guardado. */
export function cartaoFinalPrime(valor: unknown): string | null {
  const d = digitosPrime(valor);
  return d && d.length >= 8 ? d.slice(-4) : null;
}

/** "2020/2021" → 2021 (ano do modelo); "2020" → 2020; INDISPONIVEL → null. */
export function anoPrime(valor: unknown): number | null | undefined {
  const t = textoPrime(valor);
  if (t === null) return null;
  const m = /^(\d{4})(?:\s*\/\s*(\d{4}))?$/.exec(t);
  if (!m) return undefined;
  const ano = Number(m[2] ?? m[1]);
  return ano >= 1950 && ano <= 2100 ? ano : undefined;
}

/** Combustível do produto abastecido ("DIESEL S10", "GASOLINA ADITIVADA", "ALCOOL"). */
export function combustivelDoProduto(produto: string | null): Combustivel | undefined {
  if (!produto) return undefined;
  const k = chaveTexto(produto);
  if (k.startsWith('gasolina')) return 'gasolina';
  if (k.startsWith('alcool') || k.startsWith('etanol')) return 'etanol';
  if (k.startsWith('diesel') || k.startsWith('oleo diesel')) return 'diesel';
  return undefined;
}

/** Combustível cadastrado no veículo. TODOS = sem restrição → null. */
export function combustivelDoVeiculo(valor: string | null): Combustivel | null | undefined {
  if (!valor) return null;
  const k = chaveTexto(valor);
  if (k === 'todos') return null;
  if (k === 'flex') return 'flex';
  return combustivelDoProduto(valor);
}

const VINCULOS: Record<string, VinculoPrime> = {
  proprio: 'proprio',
  locado: 'locado',
  emprestado: 'emprestado',
};

/** null = INDISPONIVEL/vazio; undefined = valor que não conhecemos. */
export function vinculoPrime(valor: string | null): VinculoPrime | null | undefined {
  if (!valor) return null;
  return VINCULOS[chaveTexto(valor)];
}

/** `tipo_veiculo`: LEVE é ambíguo (carro ou picape leve) e fica sem tipo. */
const TIPOS: Record<string, VeiculoTipo | null> = {
  moto: 'moto',
  motocicleta: 'moto',
  passeio: 'carro',
  utilitario: 'caminhonete',
  pesado: 'caminhao',
  caminhao: 'caminhao',
  leve: null,
};

export function tipoVeiculoPrime(valor: string | null): VeiculoTipo | null | undefined {
  if (!valor) return null;
  const k = chaveTexto(valor);
  return k in TIPOS ? TIPOS[k] : undefined;
}

const STATUS: Record<string, AbastecimentoStatus> = {
  ok: 'aprovado',
  aprovada: 'aprovado',
  aprovado: 'aprovado',
  bloqueada: 'recusado',
  bloqueado: 'recusado',
  recusada: 'recusado',
  negada: 'recusado',
};

export function statusAbastecimentoPrime(valor: string | null): AbastecimentoStatus | undefined {
  return valor ? STATUS[chaveTexto(valor)] : undefined;
}

/** Colunas de preço da tabela "Preços da Rede" (as colunas "... ANP" vêm zeradas). */
export const COLUNAS_PRECO: [coluna: string, produto: ProdutoPosto][] = [
  ['GASOLINA', 'gasolina'],
  ['ALCOOL', 'etanol'],
  ['DIESEL', 'diesel'],
  ['DIESEL S10', 'diesel_s10'],
];

/**
 * Departamento pelo fim do nome da subunidade: "SNP01 - SERVICOS", "SNP02-PECAS",
 * "SNP01  COMERCIAL" → servicos, pecas, comercial. Sem sufixo conhecido = null.
 */
export function departamentoDaSubunidade(subunidade: string | null): DepartamentoCodigo | null {
  if (!subunidade) return null;
  const partes = subunidade.split(/\s*-\s*|\s+/).filter(Boolean);
  if (partes.length < 2) return null;
  const ultima = partes.at(-1)!;
  if (/\d/.test(ultima)) return null;
  return normalizarDepartamento(ultima) ?? null;
}

/** 1 = ativo no Prime (status_veiculo, status_condutor); 0 = inativo. */
export function ativoPrime(...valores: unknown[]): boolean {
  return valores.every((v) => inteiroPrime(v) !== 0);
}

// --- leitura das linhas ----------------------------------------------------------------

export interface LinhaNumerada {
  linha: number;
  dados: LinhaBruta;
}

/** Acesso tolerante a coluna: "ENDEREÇO", "endereco" e "Endereco" são a mesma. */
export function leitor(dados: LinhaBruta) {
  const mapa = new Map<string, unknown>();
  for (const [k, v] of Object.entries(dados)) {
    const c = chaveColuna(k);
    if (!mapa.has(c)) mapa.set(c, v);
  }
  return (coluna: string): unknown => {
    if (coluna in dados) return dados[coluna];
    return mapa.get(chaveColuna(coluna));
  };
}

function ehObjeto(v: unknown): v is LinhaBruta {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);
}

/**
 * Matriz com cabeçalho na primeira linha (tabela HTML do RPA, aba do .xlsx) → objetos.
 * linha conta o cabeçalho (1ª linha de dados = 2), somada ao deslocamento.
 */
export function objetosDeMatriz(matriz: unknown[][], deslocamento = 0): LinhaNumerada[] {
  const [cabecalho, ...resto] = matriz;
  if (!cabecalho) return [];
  const nomes = cabecalho.map((c) => (textoPrime(c) ?? '').trim());
  const chaves = nomes.map(chaveColuna);
  const saida: LinhaNumerada[] = [];
  resto.forEach((celulas, i) => {
    if (!Array.isArray(celulas)) return;
    if (celulas.every((c) => textoPrime(c) === null)) return;
    // cabeçalho repetido (paginação do relatório)
    if (celulas.every((c, j) => chaveColuna(String(c ?? '')) === chaves[j])) return;
    const dados: LinhaBruta = {};
    nomes.forEach((nome, j) => {
      if (nome) dados[nome] = celulas[j] ?? null;
    });
    saida.push({ linha: deslocamento + i + 2, dados });
  });
  return saida;
}

function tabelaTemColuna(linhas: unknown[], coluna: string | undefined): boolean {
  if (!coluna) return true;
  const alvo = chaveColuna(coluna);
  const primeira = linhas[0];
  if (Array.isArray(primeira)) return primeira.some((c) => chaveColuna(String(c ?? '')) === alvo);
  if (ehObjeto(primeira)) return Object.keys(primeira).some((k) => chaveColuna(k) === alvo);
  return false;
}

function linhasDeLista(lista: unknown[], deslocamento: number): LinhaNumerada[] {
  if (lista.length === 0) return [];
  if (Array.isArray(lista[0])) return objetosDeMatriz(lista as unknown[][], deslocamento);
  return lista.flatMap((l, i) => (ehObjeto(l) ? [{ linha: deslocamento + i + 1, dados: l }] : []));
}

/**
 * Linhas de qualquer formato que o RPA grava: lista de objetos, `{ tabelas: [{ linhas }] }`
 * (objetos ou matriz com cabeçalho) ou objeto com uma lista dentro (`{ veiculos: [...] }`).
 * `coluna`: só aceita tabelas que tenham essa coluna (o relatório pode trazer tabelas de
 * filtro). null = formato não reconhecido.
 */
export function extrairLinhas(json: unknown, coluna?: string): LinhaNumerada[] | null {
  if (Array.isArray(json)) return tabelaTemColuna(json, coluna) ? linhasDeLista(json, 0) : [];
  if (!ehObjeto(json)) return null;
  if (Array.isArray(json.tabelas)) {
    // linhas numeradas em sequência entre as tabelas (1 = primeira linha da primeira tabela)
    const saida: LinhaNumerada[] = [];
    let deslocamento = 0;
    for (const tabela of json.tabelas) {
      const linhas = ehObjeto(tabela) ? tabela.linhas : tabela;
      if (!Array.isArray(linhas)) continue;
      if (tabelaTemColuna(linhas, coluna)) saida.push(...linhasDeLista(linhas, deslocamento));
      deslocamento += linhas.length;
    }
    return saida;
  }
  const lista = Object.values(json).find(
    (v) => Array.isArray(v) && v.length > 0 && (ehObjeto(v[0]) || Array.isArray(v[0])),
  ) as unknown[] | undefined;
  if (!lista) return null;
  return tabelaTemColuna(lista, coluna) ? linhasDeLista(lista, 0) : [];
}

export function resultadoVazio<T>(): ResultadoPrime<T> {
  return { validos: [], erros: [], avisos: [], totalLinhas: 0 };
}
