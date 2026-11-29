// Leitura dos formulários de /configuracoes (regras de abastecimento e tanque por veículo),
// com as mesmas mensagens da tela antiga. Aceita vírgula como separador decimal.
import { z } from 'zod';
import type { CorpoRegra } from './api';

export const COMBUSTIVEIS_FAIXA = ['gasolina', 'etanol', 'diesel'] as const;
export type CombustivelFaixa = (typeof COMBUSTIVEIS_FAIXA)[number];
export const ROTULO_COMBUSTIVEL: Record<CombustivelFaixa, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
};

export const MSG_HORA = 'Use HH:MM.';
export const MSG_FAIXA = 'O mínimo precisa ser menor que o máximo.';

const numero = (texto: unknown) =>
  typeof texto === 'string' && texto.trim() !== '' ? Number(texto.replace(',', '.')) : NaN;

const hora = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, MSG_HORA);
const inteiro = (min: number, max: number, msgMin: string, msgMax: string) =>
  z.preprocess(
    numero,
    z
      .number({ error: 'Número inválido.' })
      .int('Use um número inteiro.')
      .min(min, msgMin)
      .max(max, msgMax),
  );
const kmL = z.preprocess(
  numero,
  z
    .number({ error: 'Número inválido.' })
    .positive('Precisa ser maior que 0.')
    .max(50, 'No máximo 50 km/l.'),
);

const regrasSchema = z
  .object({
    hora_inicio: hora,
    hora_fim: hora,
    intervalo_minimo_min: inteiro(0, 1440, 'Não pode ser negativo.', 'No máximo 1440 min (24 h).'),
    max_por_dia: inteiro(1, 20, 'Pelo menos 1 por dia.', 'No máximo 20 por dia.'),
    gasolina_min: kmL,
    gasolina_max: kmL,
    etanol_min: kmL,
    etanol_max: kmL,
    diesel_min: kmL,
    diesel_max: kmL,
  })
  .superRefine((v, ctx) => {
    if (v.hora_inicio >= v.hora_fim) {
      ctx.addIssue({
        code: 'custom',
        path: ['hora_fim'],
        message: 'O início precisa ser antes do fim.',
      });
    }
    for (const c of COMBUSTIVEIS_FAIXA) {
      if (v[`${c}_min`] >= v[`${c}_max`]) {
        ctx.addIssue({ code: 'custom', path: [`${c}_max`], message: MSG_FAIXA });
      }
    }
  });

export type Leitura<T> = { ok: true; valor: T } | { ok: false; erros: Record<string, string> };

/** Campos: hora_inicio, hora_fim, intervalo_minimo_min, max_por_dia, <combustível>_min/_max. */
export function lerFormularioRegras(form: FormData): Leitura<CorpoRegra> {
  const entrada = Object.fromEntries(
    [...form.entries()].filter((e): e is [string, string] => typeof e[1] === 'string'),
  );
  const r = regrasSchema.safeParse(entrada);
  if (!r.success) {
    const erros: Record<string, string> = {};
    for (const i of r.error.issues) erros[String(i.path[0] ?? 'form')] ??= i.message;
    return { ok: false, erros };
  }
  const v = r.data;
  return {
    ok: true,
    valor: {
      hora_inicio: v.hora_inicio,
      hora_fim: v.hora_fim,
      intervalo_minimo_min: v.intervalo_minimo_min,
      max_por_dia: v.max_por_dia,
      faixas_km_l: Object.fromEntries(
        COMBUSTIVEIS_FAIXA.map((c) => [c, { min: v[`${c}_min`], max: v[`${c}_max`] }]),
      ),
    },
  };
}

export const MSG_TANQUE = 'Use de 20 a 500 litros, ou deixe vazio para usar a do modelo.';

/** Vazio = usa a capacidade do modelo (null). */
export function lerCapacidade(
  texto: string,
): { ok: true; valor: number | null } | { ok: false; erro: string } {
  if (texto.trim() === '') return { ok: true, valor: null };
  const n = numero(texto);
  if (!Number.isFinite(n) || n < 20 || n > 500) return { ok: false, erro: MSG_TANQUE };
  return { ok: true, valor: Math.round(n * 100) / 100 };
}
