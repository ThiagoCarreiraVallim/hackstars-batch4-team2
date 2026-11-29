// DTOs das visões salvas (F11). A config usa o mesmo schema da web (`configVisaoSchema`).
import { configVisaoSchema, nomeVisaoSchema, type ConfigVisao } from '@frota/domain';
import { z } from 'zod';

export const criarVisaoSchema = z.object({
  nome: nomeVisaoSchema,
  config: configVisaoSchema,
});
export type CriarVisao = z.output<typeof criarVisaoSchema>;

export const atualizarVisaoSchema = z
  .object({
    nome: nomeVisaoSchema.optional(),
    config: configVisaoSchema.optional(),
  })
  .refine((d) => d.nome !== undefined || d.config !== undefined, {
    message: 'Informe o nome ou a configuração.',
  });
export type AtualizarVisao = z.output<typeof atualizarVisaoSchema>;

export interface VisaoSalva {
  id: string;
  nome: string;
  config: ConfigVisao;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Papéis que usam a visão personalizada (gestão de frota e diretoria). */
export const PAPEIS_VISAO = ['gestao_frota', 'diretoria'] as const;
