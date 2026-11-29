// Filtros comuns de metas, Nota da Frota e diretoria (período em meses + empresa, cidade,
// filial e departamento), já cruzados com o escopo da sessão (C4) no servidor.
import { inArray, isNull, or, type AnyColumn } from 'drizzle-orm';
import { z } from 'zod';
import type { Escopo } from '../auth/escopo';
import { inicioDiaMt, mesAtual, mesSchema, mesSeguinte } from '../comum/consulta';

export const MAX_MESES = 24;

/** `empresa=a,b` ou `empresa=a`: lista de UUIDs. */
const listaUuid = z
  .string()
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.uuid('empresa deve ser UUID.')).min(1).max(20));

export const filtrosRecorte = {
  /** Mês inicial (AAAA-MM). Sem ele: o mês de `ate` (ou o atual, em MT). */
  de: mesSchema.optional(),
  /** Mês final (AAAA-MM), inclusive. Sem ele: o mês atual em MT. */
  ate: mesSchema.optional(),
  empresa: listaUuid.optional(),
  cidade: z.string().trim().min(1).max(100).optional(),
  filialId: z.uuid().optional(),
  /** Id do departamento (departamentos.id). */
  departamento: z.uuid().optional(),
};

export const refinarPeriodo = (v: { de?: Date; ate?: Date }) => !v.de || !v.ate || v.de <= v.ate;
export const msgPeriodo = { message: 'de deve ser anterior ou igual a ate.', path: ['ate'] };
const mesesEntre = (de: Date, ate: Date) =>
  (ate.getUTCFullYear() - de.getUTCFullYear()) * 12 + ate.getUTCMonth() - de.getUTCMonth() + 1;
export const refinarTamanho = (v: { de?: Date; ate?: Date }) =>
  !v.de || !v.ate || mesesEntre(v.de, v.ate) <= MAX_MESES;
export const msgTamanho = { message: `Período de no máximo ${MAX_MESES} meses.`, path: ['de'] };

export const filtrosRecorteSchema = z
  .object(filtrosRecorte)
  .refine(refinarPeriodo, msgPeriodo)
  .refine(refinarTamanho, msgTamanho);
export type FiltrosRecorte = z.output<typeof filtrosRecorteSchema>;

/** Recorte resolvido. Lista ausente = sem restrição; `vazio` = filtro fora do escopo. */
export interface Recorte {
  empresaIds?: string[];
  cidade?: string;
  filialIds?: string[];
  departamentoIds?: string[];
  /**
   * C4: com `departamentoIds` vindos da sessão, inclui também o que não tem departamento
   * (como `restringir` de @frota/auth). Filtro explícito por departamento desliga.
   */
  incluirSemDepartamento?: boolean;
  /** Meses do período (1º dia, 00:00 UTC), em ordem. */
  meses: Date[];
  /** Período [inicio, fim) em instantes UTC (meia-noite de MT). */
  inicio: Date;
  fim: Date;
  vazio: boolean;
}

/** AAAA-MM do mês (Date 00:00 UTC). */
export const chaveMes = (mes: Date) => mes.toISOString().slice(0, 7);

export function listarMeses(de: Date, ate: Date): Date[] {
  const meses: Date[] = [];
  for (let m = de; m.getTime() <= ate.getTime(); m = mesSeguinte(m)) meses.push(m);
  return meses;
}

/** Interseção de um filtro pedido com o que o escopo permite. */
function cruzar(pedido: string[] | undefined, permitido: string[] | undefined) {
  if (!pedido) return { ids: permitido, vazio: !!permitido && permitido.length === 0 };
  if (!permitido) return { ids: pedido, vazio: false };
  const ids = pedido.filter((id) => permitido.includes(id));
  return { ids, vazio: ids.length === 0 };
}

export function resolverRecorte(f: Partial<FiltrosRecorte>, escopo: Escopo, agora: Date): Recorte {
  const atual = mesAtual(agora);
  const ate = f.ate ?? (f.de && f.de > atual ? f.de : atual);
  const de = f.de ?? ate;
  const meses = listarMeses(de, ate);
  if (meses.length > MAX_MESES) {
    throw new RangeError(`Período de no máximo ${MAX_MESES} meses.`);
  }
  const empresa = cruzar(f.empresa, escopo.empresaIds);
  const filial = cruzar(f.filialId ? [f.filialId] : undefined, escopo.filialIds);
  const dep = cruzar(f.departamento ? [f.departamento] : undefined, escopo.departamentoIds);
  return {
    empresaIds: empresa.ids,
    cidade: f.cidade,
    filialIds: filial.ids,
    departamentoIds: dep.ids,
    incluirSemDepartamento: !f.departamento && escopo.departamentoIds !== undefined,
    meses,
    inicio: inicioDiaMt(de),
    fim: inicioDiaMt(mesSeguinte(ate)),
    vazio: empresa.vazio || filial.vazio || dep.vazio,
  };
}

/** Condição do departamento no SQL (sem restrição: undefined). */
export function condicaoDepartamento(r: Recorte, coluna: AnyColumn) {
  if (!r.departamentoIds) return undefined;
  const dentro = inArray(coluna, r.departamentoIds);
  return r.incluirSemDepartamento ? or(dentro, isNull(coluna)) : dentro;
}

/** O mesmo número de meses imediatamente antes. */
export function periodoAnterior(r: Recorte): Recorte {
  const n = r.meses.length;
  const primeiro = r.meses[0]!;
  const de = new Date(Date.UTC(primeiro.getUTCFullYear(), primeiro.getUTCMonth() - n, 1));
  const ate = new Date(Date.UTC(primeiro.getUTCFullYear(), primeiro.getUTCMonth() - 1, 1));
  return { ...r, meses: listarMeses(de, ate), inicio: inicioDiaMt(de), fim: r.inicio };
}

/** Recorte de um mês só (mesmos filtros). */
export function recorteDoMes(r: Recorte, mes: Date): Recorte {
  return { ...r, meses: [mes], inicio: inicioDiaMt(mes), fim: inicioDiaMt(mesSeguinte(mes)) };
}
