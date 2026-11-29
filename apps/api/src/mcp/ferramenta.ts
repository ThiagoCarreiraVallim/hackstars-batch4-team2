// Contrato de uma ferramenta analítica do /mcp (#99). Leia `README.md` desta pasta antes de
// acrescentar uma: ela reaproveita um service que já existe, recebe a sessão da pessoa que
// pergunta (token delegado) e devolve um resumo curto + um artefato tipado de @frota/domain.
import { can, type Scope } from '@frota/auth';
import { mesCuiaba, type Artefato, type KindArtefato } from '@frota/domain';
import { z } from 'zod';
import type { Autenticado } from '../auth/usuario-atual';
import { propriedadesParaSnake } from '../comum/zod';

/** Resumo para o modelo: no máximo isto de caracteres. */
export const MAX_RESUMO = 600;

export interface ContextoFerramenta {
  usuario: Autenticado;
  agora: Date;
}

export interface ResultadoFerramenta {
  /** Texto curto para o modelo (cortado em MAX_RESUMO). */
  resumo: string;
  /** Vai inteiro no `structuredContent`, sem passar pelo modelo. */
  artefato: Artefato;
}

export interface Ferramenta<S extends z.ZodObject = z.ZodObject> {
  /** snake_case pt-BR, sem acento (ex.: `gastos_por_periodo`). */
  nome: string;
  titulo: string;
  /** Para o modelo: o que responde e quando usar. */
  descricao: string;
  /** Entrada em camelCase; o JSON Schema e os argumentos saem/entram em snake_case. */
  entrada: S;
  /** Formato do artefato (lista fechada de @frota/domain). */
  artefato: KindArtefato;
  /** Todos exigidos (`can()`); quem não tem não vê a ferramenta no tools/list. */
  escopos: readonly Scope[];
  /** Regra extra de papel (ex.: ranking só para diretoria e gestão de frota). */
  permite?: (usuario: Autenticado) => boolean;
  executar(args: z.output<S>, ctx: ContextoFerramenta): Promise<ResultadoFerramenta>;
}

/** Só para inferir o tipo dos argumentos de `executar` a partir de `entrada`. */
export function ferramenta<S extends z.ZodObject>(f: Ferramenta<S>): Ferramenta {
  return f as unknown as Ferramenta;
}

export function podeUsar(f: Ferramenta, usuario: Autenticado): boolean {
  const quem = { scopes: usuario.escopos, roles: usuario.papeis };
  return f.escopos.every((e) => can(quem, e)) && (f.permite?.(usuario) ?? true);
}

/** `inputSchema` do tools/list: JSON Schema (draft 2020-12) em snake_case. */
export function esquemaEntrada(f: Ferramenta): Record<string, unknown> {
  const json = z.toJSONSchema(f.entrada, { io: 'input', unrepresentable: 'any' }) as Record<
    string,
    unknown
  >;
  delete json.$schema;
  return propriedadesParaSnake(json) as Record<string, unknown>;
}

export function cortarResumo(texto: string): string {
  const limpo = texto.trim();
  return limpo.length <= MAX_RESUMO ? limpo : `${limpo.slice(0, MAX_RESUMO - 1)}…`;
}

// --- Peças de entrada comuns ---------------------------------------------------------------

export const mesEntrada = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.')
  .describe('Mês no formato AAAA-MM (fuso de Cuiabá).');

export const diaEntrada = z.iso
  .date('Use o formato AAAA-MM-DD.')
  .describe('Dia no formato AAAA-MM-DD (fuso de Cuiabá).');

export const periodoEntrada = {
  de: mesEntrada.optional().describe('Primeiro mês (AAAA-MM). Sem ele: o mês de `ate`.'),
  ate: mesEntrada.optional().describe('Último mês (AAAA-MM), incluído. Sem ele: o mês atual.'),
};

export const areaEntrada = {
  empresaId: z.uuid().optional().describe('Empresa (id de opcoes_filtro).'),
  filialId: z.uuid().optional().describe('Unidade/filial (id de opcoes_filtro).'),
  departamentoId: z.uuid().optional().describe('Setor/departamento (id de opcoes_filtro).'),
};

/** Período resolvido: sem `ate`, o mês atual em Cuiabá; sem `de`, o próprio `ate`. */
export function resolverPeriodo(
  p: { de?: string; ate?: string },
  agora: Date,
): { de: string; ate: string } {
  const atual = mesCuiaba(agora);
  const ate = p.ate ?? (p.de && p.de > atual ? p.de : atual);
  return { de: p.de ?? ate, ate };
}

// --- Texto do resumo (pt-BR) ---------------------------------------------------------------

const MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 123456 (centavos) → "R$ 1.234,56". */
export const reais = (centavos: number) => MOEDA.format(centavos / 100).replace(/\u00a0/g, ' ');

export const numero = (n: number, casas = 0) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** "2026-10" → "10/2026". */
export const mesBr = (mes: string) => `${mes.slice(5, 7)}/${mes.slice(0, 4)}`;

export const periodoBr = (p: { de: string; ate: string }) =>
  p.de === p.ate ? mesBr(p.de) : `${mesBr(p.de)} a ${mesBr(p.ate)}`;

/** Instante → AAAA-MM-DD no fuso de Cuiabá (UTC-4, sem horário de verão). */
export function diaCuiaba(instante: Date): string {
  return new Date(instante.getTime() - 4 * 3_600_000).toISOString().slice(0, 10);
}

/** "2026-10-05" → "05/10/2026". */
export const diaBr = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
