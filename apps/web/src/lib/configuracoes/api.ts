// Contratos da API usados em /configuracoes (#91, #47): regras de abastecimento (F14), tanque
// por modelo e por veículo, modelo de checklist versionado e subunidades. A API fala
// snake_case; a resposta passa pelo zod (R7) e vira camelCase aqui.
import { SUBUNIDADE_TIPOS, TIPOS_PERGUNTA_CHECKLIST } from '@frota/domain';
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
    atualizado_por: z.string().nullable().optional(),
    /** Nome de quem alterou (usuarios.nome); null = seed, agente ou sem cadastro. */
    atualizado_por_nome: z.string().nullable().optional(),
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
    atualizadoPor: r.atualizado_por ?? null,
    atualizadoPorNome: r.atualizado_por_nome ?? null,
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

// --- tanque por veículo (GET|PUT /regras-abastecimento/tanques-veiculos) -----------------

export const tanqueVeiculoSchema = z
  .object({
    veiculo_id: z.string(),
    placa: z.string(),
    marca: z.string(),
    modelo: z.string(),
    capacidade_veiculo_l: z.number().nullable(),
    capacidade_modelo_l: z.number().nullable(),
    capacidade_efetiva_l: z.number().nullable(),
  })
  .transform((t) => ({
    veiculoId: t.veiculo_id,
    placa: t.placa,
    marca: t.marca,
    modelo: t.modelo,
    capacidadeVeiculoL: t.capacidade_veiculo_l,
    capacidadeModeloL: t.capacidade_modelo_l,
    capacidadeEfetivaL: t.capacidade_efetiva_l,
  }));
export type TanqueVeiculo = z.output<typeof tanqueVeiculoSchema>;

export const listaTanquesVeiculosSchema = z.object({
  itens: z.array(tanqueVeiculoSchema),
  total: z.number(),
});
export type ListaTanques = z.output<typeof listaTanquesVeiculosSchema>;

// --- modelo de checklist para editar (GET /checklist-modelos/configuracao) -------------------

export const fotoModeloSchema = z.object({
  id: z.string(),
  posicao: z.string(),
  rotulo: z.string(),
  instrucao: z.string(),
  obrigatoria: z.boolean(),
  ativo: z.boolean(),
  ordem: z.number(),
  /** A do painel não desliga: a IA lê o hodômetro dela. */
  travada: z.boolean(),
});
export type FotoModelo = z.output<typeof fotoModeloSchema>;

export const perguntaModeloSchema = z
  .object({
    id: z.string(),
    codigo: z.string(),
    bloco: z.string(),
    rotulo: z.string(),
    tipo: z.enum(TIPOS_PERGUNTA_CHECKLIST),
    ativo: z.boolean(),
    abre_chamado: z.boolean(),
    resposta_problema: z.enum(['sim', 'nao']).nullable(),
    categoria_chamado: z.string().nullable(),
    ordem: z.number(),
  })
  .transform((p) => ({
    id: p.id,
    codigo: p.codigo,
    bloco: p.bloco,
    rotulo: p.rotulo,
    tipo: p.tipo,
    ativo: p.ativo,
    abreChamado: p.abre_chamado,
    respostaProblema: p.resposta_problema,
    categoriaChamado: p.categoria_chamado,
    ordem: p.ordem,
  }));
export type PerguntaModelo = z.output<typeof perguntaModeloSchema>;

export const modeloChecklistSchema = z
  .object({
    id: z.string(),
    codigo: z.string(),
    nome: z.string(),
    versao: z.number().int(),
    atualizado_em: dataHora,
    atualizado_por: z.string().nullable(),
    atualizado_por_nome: z.string().nullable(),
    fotos: z.array(fotoModeloSchema),
    perguntas: z.array(perguntaModeloSchema),
  })
  .transform((m) => ({
    id: m.id,
    codigo: m.codigo,
    nome: m.nome,
    versao: m.versao,
    atualizadoEm: m.atualizado_em,
    atualizadoPor: m.atualizado_por,
    atualizadoPorNome: m.atualizado_por_nome,
    fotos: m.fotos,
    perguntas: m.perguntas,
  }));
export type ModeloChecklist = z.output<typeof modeloChecklistSchema>;

export const versaoChecklistSchema = z
  .object({
    id: z.string(),
    versao: z.number().int(),
    ativo: z.boolean(),
    atualizado_em: dataHora,
    atualizado_por: z.string().nullable(),
    atualizado_por_nome: z.string().nullable(),
    resumo: z.array(z.string()),
  })
  .transform((v) => ({
    id: v.id,
    versao: v.versao,
    ativo: v.ativo,
    atualizadoEm: v.atualizado_em,
    atualizadoPor: v.atualizado_por,
    atualizadoPorNome: v.atualizado_por_nome,
    resumo: v.resumo,
  }));
export type VersaoChecklist = z.output<typeof versaoChecklistSchema>;

/** Corpo do POST /checklist-modelos/:id/versoes (só o que mudou). */
export interface CorpoNovaVersao {
  versao_base: number;
  fotos: { id: string; ativo: boolean }[];
  perguntas: {
    id: string | null;
    rotulo: string;
    ativo: boolean;
    abre_chamado: boolean;
    resposta_problema: 'sim' | 'nao' | null;
    categoria_chamado: string | null;
  }[];
}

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
