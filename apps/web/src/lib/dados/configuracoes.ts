// Configurações editáveis pela gestão de frota, sem novo deploy (VALIDACAO-CLIENTE §3.5):
// regras de abastecimento fora do normal (F14) e cadastros de subunidades (filial,
// departamento, centro de custo) usados em filtros e agrupamentos. Mock em memória, validado
// com zod. Troca futura: GET/PUT /configuracoes/abastecimento e GET/POST /subunidades.
import { z } from 'zod';
import { AGORA, departamentos, filiais, veiculos } from './__fixtures__/frota';
import { EMPRESAS_GRUPO, empresaDaCidade } from './veiculos';

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato HH:MM.');
const kmL = z.coerce.number({ error: 'Número inválido.' }).positive('Precisa ser maior que 0.');
const faixa = z
  .object({ min: kmL, max: kmL })
  .refine((f) => f.min < f.max, { message: 'O mínimo precisa ser menor que o máximo.' });

export const COMBUSTIVEIS = ['etanol', 'gasolina', 'diesel'] as const;
export type Combustivel = (typeof COMBUSTIVEIS)[number];

export const regrasAbastecimentoSchema = z
  .object({
    janela: z.object({ inicio: hora, fim: hora, fuso: z.literal('America/Cuiaba') }),
    intervaloMinimoMin: z.coerce
      .number({ error: 'Número inválido.' })
      .int('Use minutos inteiros.')
      .min(0)
      .max(1440, 'No máximo 1440 min (24 h).'),
    maximoPorDia: z.coerce
      .number({ error: 'Número inválido.' })
      .int('Use um número inteiro.')
      .min(1, 'Pelo menos 1 por dia.')
      .max(20),
    faixasKmPorLitro: z.object({ etanol: faixa, gasolina: faixa, diesel: faixa }),
    tanques: z
      .array(
        z.object({
          modelo: z.string().min(1),
          litros: z.coerce
            .number({ error: 'Número inválido.' })
            .int()
            .min(20, 'Tanque com pelo menos 20 L.')
            .max(200),
        }),
      )
      .min(1),
    atualizadoPor: z.string().min(1),
    atualizadoEm: z.coerce.date(),
  })
  .refine((r) => r.janela.inicio < r.janela.fim, {
    message: 'O início da janela precisa ser antes do fim.',
    path: ['janela'],
  });

export type RegrasAbastecimento = z.infer<typeof regrasAbastecimentoSchema>;

/** Valores iniciais passados pelo cliente (manual de bloqueios, 28/11). */
const REGRAS_INICIAIS: RegrasAbastecimento = regrasAbastecimentoSchema.parse({
  janela: { inicio: '05:00', fim: '21:00', fuso: 'America/Cuiaba' },
  intervaloMinimoMin: 120,
  maximoPorDia: 3,
  faixasKmPorLitro: {
    etanol: { min: 6, max: 12 },
    gasolina: { min: 9, max: 13 },
    diesel: { min: 5, max: 13 },
  },
  tanques: [
    { modelo: 'Strada', litros: 58 },
    { modelo: 'Oroch', litros: 45 },
    { modelo: 'Uno', litros: 48 },
    { modelo: 'Polo', litros: 52 },
  ],
  atualizadoPor: 'Ana Ribeiro',
  atualizadoEm: new Date('2026-11-28T10:01:00-04:00'),
});

let regras: RegrasAbastecimento = REGRAS_INICIAIS;

export async function obterRegrasAbastecimento(): Promise<RegrasAbastecimento> {
  return regras;
}

export type Erros = Record<string, string>;

/**
 * Lê o formulário (campos planos: janelaInicio, janelaFim, intervalo, maximoDia,
 * etanolMin, etanolMax, …, tanque:<modelo>) e grava se for válido.
 */
export async function salvarRegrasAbastecimento(
  entrada: Record<string, string>,
  atualizadoPor: string,
): Promise<{ ok: true; regras: RegrasAbastecimento } | { ok: false; erros: Erros }> {
  const candidato = {
    janela: { inicio: entrada.janelaInicio, fim: entrada.janelaFim, fuso: 'America/Cuiaba' },
    intervaloMinimoMin: entrada.intervalo,
    maximoPorDia: entrada.maximoDia,
    faixasKmPorLitro: Object.fromEntries(
      COMBUSTIVEIS.map((c) => [c, { min: entrada[`${c}Min`], max: entrada[`${c}Max`] }]),
    ),
    tanques: regras.tanques.map((t) => ({
      modelo: t.modelo,
      litros: entrada[`tanque:${t.modelo}`] ?? t.litros,
    })),
    atualizadoPor,
    atualizadoEm: AGORA,
  };
  const r = regrasAbastecimentoSchema.safeParse(candidato);
  if (!r.success) {
    const erros: Erros = {};
    for (const i of r.error.issues) {
      const [a, b] = i.path.map(String);
      const chave =
        a === 'janela'
          ? 'janela'
          : a === 'intervaloMinimoMin'
            ? 'intervalo'
            : a === 'maximoPorDia'
              ? 'maximoDia'
              : a === 'faixasKmPorLitro'
                ? `${b}`
                : a === 'tanques'
                  ? `tanque:${regras.tanques[Number(b)]?.modelo}`
                  : (a ?? 'form');
      erros[chave] ??= i.message;
    }
    return { ok: false, erros };
  }
  regras = r.data;
  return { ok: true, regras };
}

// --- subunidades ------------------------------------------------------------------------

export const TIPOS_SUBUNIDADE = ['empresa', 'filial', 'departamento', 'centro_custo'] as const;
export type TipoSubunidade = (typeof TIPOS_SUBUNIDADE)[number];

export const TIPO_SUBUNIDADE_ROTULOS: Record<TipoSubunidade, { rotulo: string; plural: string }> = {
  empresa: { rotulo: 'Empresa do grupo', plural: 'Empresas' },
  filial: { rotulo: 'Filial', plural: 'Filiais' },
  departamento: { rotulo: 'Departamento', plural: 'Departamentos' },
  centro_custo: { rotulo: 'Centro de custo', plural: 'Centros de custo' },
};

export const subunidadeSchema = z.object({
  tipo: z.enum(TIPOS_SUBUNIDADE, { error: 'Escolha o tipo.' }),
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,20}$/, 'Código com 2 a 20 letras, números ou hífen.'),
  nome: z.string().trim().min(2, 'Nome com pelo menos 2 letras.').max(80),
});

export interface Subunidade extends z.infer<typeof subunidadeSchema> {
  id: string;
  veiculos: number | null;
}

const sigla = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[^A-Za-z ]/g, '')
    .split(' ')
    .filter((p) => p.length > 2)
    .map((p) => p.slice(0, 3))
    .join('')
    .toUpperCase()
    .slice(0, 6);

function semente(): Subunidade[] {
  const cidade = new Map(filiais.map((f) => [f.id, f.cidade]));
  return [
    ...EMPRESAS_GRUPO.map((e, i) => ({
      id: `00000000-0000-4000-a100-${String(i + 1).padStart(12, '0')}`,
      tipo: 'empresa' as const,
      codigo: e.id.toUpperCase(),
      nome: e.nome,
      veiculos: veiculos.filter((v) => empresaDaCidade(cidade.get(v.filialId)!) === e.id).length,
    })),
    ...filiais.map((f) => ({
      id: f.id,
      tipo: 'filial' as const,
      codigo: `FIL-${sigla(f.cidade)}`,
      nome: f.cidade,
      veiculos: veiculos.filter((v) => v.filialId === f.id).length,
    })),
    ...departamentos.map((d) => ({
      id: d.id,
      tipo: 'departamento' as const,
      codigo: d.codigo.toUpperCase().slice(0, 6),
      nome: d.nome,
      veiculos: veiculos.filter((v) => v.departamentoId === d.id).length,
    })),
    ...[
      // Áreas da planilha de custo operacional do cliente (orçado × realizado).
      ['CC-ADM', 'ADM'],
      ['CC-CORP', 'Corporativo'],
      ['CC-DIG', 'Negócios Digitais'],
      ['CC-MAQ', 'Máquinas'],
      ['CC-PEC', 'Peças'],
      ['CC-SRV', 'Serviços'],
    ].map(([codigo, nome], i) => ({
      id: `00000000-0000-4000-a000-${String(i + 1).padStart(12, '0')}`,
      tipo: 'centro_custo' as const,
      codigo: codigo!,
      nome: nome!,
      veiculos: null,
    })),
  ];
}

let subunidades: Subunidade[] | undefined;

export async function listarSubunidades(tipo?: TipoSubunidade): Promise<Subunidade[]> {
  subunidades ??= semente();
  return subunidades.filter((s) => !tipo || s.tipo === tipo);
}

export async function cadastrarSubunidade(
  entrada: Record<string, string>,
): Promise<{ ok: true; subunidade: Subunidade } | { ok: false; erros: Erros }> {
  const r = subunidadeSchema.safeParse(entrada);
  if (!r.success) {
    const erros: Erros = {};
    for (const i of r.error.issues) erros[String(i.path[0])] ??= i.message;
    return { ok: false, erros };
  }
  const lista = await listarSubunidades();
  if (lista.some((s) => s.tipo === r.data.tipo && s.codigo === r.data.codigo))
    return { ok: false, erros: { codigo: 'Já existe uma subunidade com este código.' } };
  const n = lista.filter((s) => s.id.startsWith('00000000-0000-4000-b')).length + 1;
  const subunidade: Subunidade = {
    ...r.data,
    id: `00000000-0000-4000-b000-${String(n).padStart(12, '0')}`,
    veiculos: 0,
  };
  subunidades!.push(subunidade);
  return { ok: true, subunidade };
}

/** Só para testes. */
export function reiniciarConfiguracoes(): void {
  regras = REGRAS_INICIAIS;
  subunidades = undefined;
}
