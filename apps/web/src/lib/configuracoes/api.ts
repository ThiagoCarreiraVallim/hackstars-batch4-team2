// Contratos da API usados em /configuracoes (#91): regras de abastecimento (F14), tanque por
// modelo, modelo de checklist vigente e subunidades. A API fala snake_case; a resposta passa
// pelo zod (R7) e vira camelCase aqui.
import { SUBUNIDADE_TIPOS } from '@frota/domain';
import { z } from 'zod';

const dataHora = z.coerce.date();
const faixa = z.object({ min: z.number(), max: z.number() });

export const regraSchema = z
  .object({
    id: z.string(),
    escopo: z.enum(['geral', 'filial', 'veiculo']),
    filial_id: z.string().nullable(),
    veiculo_id: z.string().nullable(),
    hora_inicio: z.string(),
    hora_fim: z.string(),
    fuso_horario: z.string(),
    intervalo_minimo_min: z.number(),
    max_por_dia: z.number(),
    faixas_km_l: z.object({
      gasolina: faixa.optional(),
      etanol: faixa.optional(),
      diesel: faixa.optional(),
    }),
    ativo: z.boolean(),
    versao: z.number(),
    atualizado_em: dataHora,
  })
  .transform((r) => ({
    id: r.id,
    escopo: r.escopo,
    filialId: r.filial_id,
    veiculoId: r.veiculo_id,
    horaInicio: r.hora_inicio.slice(0, 5),
    horaFim: r.hora_fim.slice(0, 5),
    fusoHorario: r.fuso_horario,
    intervaloMinimoMin: r.intervalo_minimo_min,
    maxPorDia: r.max_por_dia,
    faixasKmL: r.faixas_km_l,
    ativo: r.ativo,
    versao: r.versao,
    atualizadoEm: r.atualizado_em,
  }));
export type Regra = z.output<typeof regraSchema>;

export const tanqueSchema = z
  .object({
    id: z.string(),
    marca: z.string(),
    modelo: z.string(),
    capacidade_l: z.number(),
    veiculos: z.number(),
  })
  .transform(({ capacidade_l, ...t }) => ({ ...t, capacidadeL: capacidade_l }));
export type Tanque = z.output<typeof tanqueSchema>;

export const modeloChecklistSchema = z.object({
  id: z.string(),
  versao: z.number(),
  nome: z.string(),
  fotos: z.array(
    z.object({
      id: z.string(),
      posicao: z.string(),
      rotulo: z.string(),
      obrigatoria: z.boolean(),
      ordem: z.number(),
    }),
  ),
  perguntas: z.array(
    z
      .object({
        codigo: z.string(),
        rotulo: z.string(),
        problema_quando: z.enum(['sim', 'nao']),
        abre_chamado: z.boolean(),
        categoria_chamado: z.string().nullable(),
      })
      .transform((p) => ({
        codigo: p.codigo,
        rotulo: p.rotulo,
        problemaQuando: p.problema_quando,
        abreChamado: p.abre_chamado,
        categoriaChamado: p.categoria_chamado,
      })),
  ),
  itens: z.array(z.object({ codigo: z.string(), rotulo: z.string(), bloco: z.string() })),
});
export type ModeloChecklist = z.output<typeof modeloChecklistSchema>;

export const subunidadeSchema = z.object({
  id: z.string(),
  tipo: z.enum(SUBUNIDADE_TIPOS),
  codigo: z.string(),
  nome: z.string(),
  ativo: z.boolean(),
  veiculos: z.number(),
});
export type Subunidade = z.output<typeof subunidadeSchema>;

/**
 * Tipos de subunidade cadastrados nesta tela. Filial e departamento têm tela própria
 * (Cadastro › Filiais e /departamentos), com as tabelas que o resto do sistema usa.
 */
export const TIPOS_SUBUNIDADE_TELA = ['centro_custo', 'regional', 'outro'] as const;
export type TipoSubunidadeTela = (typeof TIPOS_SUBUNIDADE_TELA)[number];

export const TIPO_SUBUNIDADE_ROTULOS: Record<
  TipoSubunidadeTela,
  { rotulo: string; plural: string }
> = {
  centro_custo: { rotulo: 'Centro de custo', plural: 'Centros de custo' },
  regional: { rotulo: 'Regional', plural: 'Regionais' },
  outro: { rotulo: 'Outro', plural: 'Outros' },
};
