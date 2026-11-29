// Visão personalizada (F11): configuração da tabela dinâmica que a pessoa monta e salva.
// O mesmo schema valida o que a web lê da URL (`?v=`) e o que a API grava em `visoes_salvas`.
import { z } from 'zod';

export const INDICADORES_VISAO = ['gasto', 'litros', 'bloqueios'] as const;
export type IndicadorVisao = (typeof INDICADORES_VISAO)[number];

export const GRAFICOS_VISAO = ['tabela', 'barras', 'separados', 'linha', 'pizza'] as const;
export type GraficoVisao = (typeof GRAFICOS_VISAO)[number];

export const DIMENSOES_VISAO = [
  'mes',
  'empresa',
  'filial',
  'cidade',
  'departamento',
  'categoria',
  'combustivel',
  'frota',
  'regra',
  'veiculo',
  'condutor',
] as const;
export type DimensaoVisao = (typeof DIMENSOES_VISAO)[number];

export const ROTULOS_INDICADOR_VISAO: Record<IndicadorVisao, string> = {
  gasto: 'Gasto (R$)',
  litros: 'Litros',
  bloqueios: 'Bloqueios (nº)',
};

export const ROTULOS_GRAFICO_VISAO: Record<GraficoVisao, string> = {
  tabela: 'Tabela',
  barras: 'Barras',
  separados: 'Separados',
  linha: 'Linha',
  pizza: 'Pizza',
};

export const ROTULOS_DIMENSAO_VISAO: Record<DimensaoVisao, string> = {
  mes: 'Mês',
  empresa: 'Empresa',
  filial: 'Filial',
  cidade: 'Cidade',
  departamento: 'Departamento',
  categoria: 'Tipo de gasto',
  combustivel: 'Combustível',
  frota: 'Frota (própria ou locada)',
  regra: 'Regra do Prime',
  veiculo: 'Veículo',
  condutor: 'Condutor',
};

/** Dimensões de cada indicador, na ordem dos seletores (contrato C3). */
const DIMENSOES_GASTOS: readonly DimensaoVisao[] = [
  'mes',
  'empresa',
  'cidade',
  'filial',
  'departamento',
  'categoria',
  'combustivel',
  'frota',
];
const DIMENSOES_POR_INDICADOR: Record<IndicadorVisao, readonly DimensaoVisao[]> = {
  gasto: DIMENSOES_GASTOS,
  litros: DIMENSOES_GASTOS,
  bloqueios: ['mes', 'empresa', 'cidade', 'filial', 'departamento', 'regra', 'veiculo', 'condutor'],
};

/** Gasto e litros saem de /indicadores/gastos; bloqueios, de /indicadores/bloqueios. */
export function dimensoesDoIndicador(indicador: IndicadorVisao): readonly DimensaoVisao[] {
  return DIMENSOES_POR_INDICADOR[indicador];
}

/** Máximo de meses num pedido à C3 (de…ate inclusive). */
export const MAX_MESES_VISAO = 24;
/** Visões salvas por pessoa. */
export const MAX_VISOES_SALVAS = 50;
export const MAX_NOME_VISAO = 60;

const RE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

function mesesEntre(de: string, ate: string): number {
  const [a1, m1] = de.split('-').map(Number) as [number, number];
  const [a2, m2] = ate.split('-').map(Number) as [number, number];
  return (a2 - a1) * 12 + (m2 - m1) + 1;
}

export const periodoVisaoSchema = z
  .object({
    de: z.string().regex(RE_MES, 'Use o formato AAAA-MM.'),
    ate: z.string().regex(RE_MES, 'Use o formato AAAA-MM.'),
  })
  .refine((p) => p.de <= p.ate, { message: 'O início precisa vir antes do fim.', path: ['de'] })
  .refine((p) => mesesEntre(p.de, p.ate) <= MAX_MESES_VISAO, {
    message: `O período vai até ${MAX_MESES_VISAO} meses.`,
    path: ['ate'],
  });

const dimensao = z.enum(DIMENSOES_VISAO);

/**
 * Configuração da visão. `filtros`: dimensão ausente = todos os valores; lista vazia = nenhum;
 * senão, só os valores marcados (chaves da C3: id quando há, senão o próprio valor).
 */
export const configVisaoSchema = z.object({
  versao: z.literal(1),
  indicador: z.enum(INDICADORES_VISAO),
  grafico: z.enum(GRAFICOS_VISAO),
  linhas: dimensao,
  colunas: dimensao.nullable(),
  filtros: z.partialRecord(dimensao, z.array(z.string().max(200)).max(500)),
  periodo: periodoVisaoSchema,
});
export type ConfigVisao = z.output<typeof configVisaoSchema>;

/** Nome de uma visão salva (1 a 60 caracteres, sem espaços nas pontas). */
export const nomeVisaoSchema = z
  .string({ error: 'Informe o nome da visão.' })
  .trim()
  .min(1, 'Informe o nome da visão.')
  .max(MAX_NOME_VISAO, `Use até ${MAX_NOME_VISAO} caracteres.`);
