// Leitura e validação (zod) do formulário "Editar metas": uma linha por departamento e a
// linha "Padrão para departamento novo". Linha toda em branco = sem meta própria (herda o padrão).
import { z } from 'zod';

export const PADRAO = 'padrao';

export const CAMPOS_META = [
  { campo: 'combustivel', rotulo: 'Combustível (L/mês)' },
  { campo: 'manutencao', rotulo: 'Manutenção (R$/mês)' },
  { campo: 'custo_km', rotulo: 'Custo por km (R$)' },
  { campo: 'checklist', rotulo: 'Checklists em dia (%)' },
] as const;

/** "1.500,50" → 1500.5; "1,2" → 1.2; vazio → undefined. */
export function lerNumero(valor: FormDataEntryValue | null): number | undefined {
  const s = String(valor ?? '').trim();
  if (!s) return undefined;
  const normal = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(normal);
  return Number.isFinite(n) ? n : Number.NaN;
}

const positivo = (max: number) =>
  z
    .number({ message: 'Informe um número.' })
    .refine((n) => !Number.isNaN(n), 'Informe um número.')
    .refine((n) => n > 0, 'Informe um número maior que zero.')
    .refine((n) => n <= max, `Informe no máximo ${max.toLocaleString('pt-BR')}.`);

const linhaSchema = z.object({
  combustivel: positivo(100_000),
  manutencao: z
    .number({ message: 'Informe um número.' })
    .refine((n) => !Number.isNaN(n) && n >= 0, 'Informe um número maior ou igual a zero.')
    .refine((n) => n <= 10_000_000, 'Informe no máximo 10.000.000.'),
  custo_km: positivo(100),
  checklist: z
    .number({ message: 'Informe um número.' })
    .refine((n) => Number.isInteger(n) && n >= 0 && n <= 100, 'Informe um inteiro de 0 a 100.'),
});

const UUID = z.uuid();

export interface MetaParaSalvar {
  filial_id: string | null;
  departamento_id: string | null;
  competencia_inicio: string;
  combustivel_litros_mes: number;
  manutencao_reais_mes: number;
  custo_km_reais: number;
  checklist_em_dia_pct: number;
}

export type Leitura =
  { ok: true; metas: MetaParaSalvar[] } | { ok: false; erros: Record<string, string> };

/** Campos: `filial`, `vale_a_partir` (AAAA-MM), `linhas` (ids) e `<id>.<campo>`. */
export function lerFormularioMetas(form: FormData): Leitura {
  const erros: Record<string, string> = {};
  const filial = String(form.get('filial') ?? '').trim();
  const filialId = filial && filial !== 'todas' ? filial : null;
  if (filialId && !UUID.safeParse(filialId).success) erros.filial = 'Filial inválida.';
  const mes = String(form.get('vale_a_partir') ?? '').trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) erros.vale_a_partir = 'Informe o mês (AAAA-MM).';
  const ids = String(form.get('linhas') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const metas: MetaParaSalvar[] = [];
  for (const id of ids) {
    if (id !== PADRAO && !UUID.safeParse(id).success) continue;
    const bruto = Object.fromEntries(
      CAMPOS_META.map(({ campo }) => [campo, lerNumero(form.get(`${id}.${campo}`))]),
    );
    const vazia = Object.values(bruto).every((v) => v === undefined);
    if (vazia && id !== PADRAO) continue;
    const r = linhaSchema.safeParse(bruto);
    if (!r.success) {
      for (const issue of r.error.issues) {
        erros[`${id}.${String(issue.path[0])}`] =
          bruto[String(issue.path[0])] === undefined ? 'Preencha este campo.' : issue.message;
      }
      continue;
    }
    metas.push({
      filial_id: filialId,
      departamento_id: id === PADRAO ? null : id,
      competencia_inicio: mes,
      combustivel_litros_mes: r.data.combustivel,
      manutencao_reais_mes: r.data.manutencao,
      custo_km_reais: r.data.custo_km,
      checklist_em_dia_pct: r.data.checklist,
    });
  }
  return Object.keys(erros).length ? { ok: false, erros } : { ok: true, metas };
}
