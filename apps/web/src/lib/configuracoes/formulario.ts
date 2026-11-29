// Leitura dos formulários de /configuracoes com zod, nas mesmas regras da API (a API valida
// de novo). Erros voltam por campo; o corpo sai em snake_case, pronto para a API.
import { z } from 'zod';
import type { Tanque } from './api';
import { TIPOS_SUBUNIDADE_TELA } from './api';

export type Campos = Record<string, string | undefined>;
export type Erros = Record<string, string>;
export type Lido<T> = { ok: true; valor: T } | { ok: false; erros: Erros };

export const COMBUSTIVEIS_REGRA = ['gasolina', 'etanol', 'diesel'] as const;
export type CombustivelRegra = (typeof COMBUSTIVEIS_REGRA)[number];

const vazio = (v: unknown) => v === undefined || v === null || String(v).trim() === '';
const numero = (v: unknown) => (vazio(v) ? undefined : Number(String(v).replace(',', '.')));

const hora = z
  .string({ error: 'Informe o horário.' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (00:00 a 23:59).');
const inteiro = (min: number, max: number, msg: string) =>
  z.preprocess(
    numero,
    z
      .number({ error: 'Informe um número.' })
      .int('Use um número inteiro.')
      .min(min, msg)
      .max(max, msg),
  );
const kmL = z.preprocess(
  numero,
  z.number({ error: 'Informe um número.' }).positive('Maior que 0.').max(50, 'No máximo 50 km/l.'),
);

const regrasSchema = z
  .object({
    horaInicio: hora,
    horaFim: hora,
    intervalo: inteiro(0, 1440, 'Entre 0 e 1440 minutos.'),
    maximoDia: inteiro(1, 20, 'Entre 1 e 20 por dia.'),
  })
  .refine((r) => r.horaInicio < r.horaFim, {
    message: 'O início precisa ser antes do fim.',
    path: ['janela'],
  });

/** Corpo do POST/PATCH /regras-abastecimento. */
export interface CorpoRegras {
  hora_inicio: string;
  hora_fim: string;
  intervalo_minimo_min: number;
  max_por_dia: number;
  faixas_km_l: Partial<Record<CombustivelRegra, { min: number; max: number }>>;
}

const errosDe = (e: z.ZodError, prefixo = ''): Erros => {
  const erros: Erros = {};
  for (const i of e.issues) erros[`${prefixo}${String(i.path[0] ?? 'form')}`] ??= i.message;
  return erros;
};

/** Campos: horaInicio, horaFim, intervalo, maximoDia, <combustível>Min/Max (vazio = sem faixa). */
export function lerRegras(c: Campos): Lido<CorpoRegras> {
  const erros: Erros = {};
  const base = regrasSchema.safeParse(c);
  if (!base.success) Object.assign(erros, errosDe(base.error));
  const faixas: CorpoRegras['faixas_km_l'] = {};
  for (const comb of COMBUSTIVEIS_REGRA) {
    const [min, max] = [c[`${comb}Min`], c[`${comb}Max`]];
    if (vazio(min) && vazio(max)) continue;
    const r = z.object({ min: kmL, max: kmL }).safeParse({ min, max });
    if (!r.success) erros[comb] = r.error.issues[0]!.message;
    else if (r.data.min >= r.data.max) erros[comb] = 'O mínimo precisa ser menor que o máximo.';
    else faixas[comb] = r.data;
  }
  if (!base.success || Object.keys(erros).length > 0) return { ok: false, erros };
  return {
    ok: true,
    valor: {
      hora_inicio: base.data.horaInicio,
      hora_fim: base.data.horaFim,
      intervalo_minimo_min: base.data.intervalo,
      max_por_dia: base.data.maximoDia,
      faixas_km_l: faixas,
    },
  };
}

const capacidade = z.preprocess(
  numero,
  z
    .number({ error: 'Informe os litros.' })
    .positive('Maior que 0.')
    .max(500, 'No máximo 500 litros.'),
);

/** Campos `tanque:<id>`; devolve só os tanques cuja capacidade mudou. */
export function lerTanques(
  c: Campos,
  atuais: Pick<Tanque, 'id' | 'capacidadeL'>[],
): Lido<{ id: string; capacidade_l: number }[]> {
  const erros: Erros = {};
  const mudancas: { id: string; capacidade_l: number }[] = [];
  for (const t of atuais) {
    const r = capacidade.safeParse(c[`tanque:${t.id}`]);
    if (!r.success) erros[`tanque:${t.id}`] = r.error.issues[0]!.message;
    else if (r.data !== t.capacidadeL) mudancas.push({ id: t.id, capacidade_l: r.data });
  }
  return Object.keys(erros).length > 0 ? { ok: false, erros } : { ok: true, valor: mudancas };
}

const subunidadeSchema = z.object({
  tipo: z.enum(TIPOS_SUBUNIDADE_TELA, { error: 'Escolha o tipo.' }),
  /** A API guarda o código em minúsculas com _ (ex.: "CC-5010" vira "cc_5010"). */
  codigo: z
    .string({ error: 'Informe o código.' })
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/[\s-]+/g, '_'))
    .pipe(z.string().regex(/^[a-z0-9_]{1,50}$/, 'Use letras, números, - ou _ (até 50).')),
  nome: z
    .string({ error: 'Informe o nome.' })
    .trim()
    .min(2, 'Nome com pelo menos 2 letras.')
    .max(100, 'No máximo 100 letras.'),
});
export type CorpoSubunidade = z.output<typeof subunidadeSchema>;

export function lerSubunidade(c: Campos): Lido<CorpoSubunidade> {
  const r = subunidadeSchema.safeParse(c);
  return r.success ? { ok: true, valor: r.data } : { ok: false, erros: errosDe(r.error) };
}

export const MSG_TANQUE = 'Use de 20 a 500 litros, ou deixe vazio para usar a do modelo.';

/** Tanque deste veículo (F14): vazio = usa a capacidade do modelo (null). */
export function lerCapacidade(
  texto: string,
): { ok: true; valor: number | null } | { ok: false; erro: string } {
  if (texto.trim() === '') return { ok: true, valor: null };
  const n = numero(texto);
  if (n === undefined || !Number.isFinite(n) || n < 20 || n > 500)
    return { ok: false, erro: MSG_TANQUE };
  return { ok: true, valor: Math.round(n * 100) / 100 };
}
