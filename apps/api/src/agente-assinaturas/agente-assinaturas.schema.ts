// Resumos agendados por WhatsApp (#104): GET e PUT /agente/assinaturas para a própria pessoa
// (sessão do web ou token delegado do agente). Contrato do agente em
// apps/agent/agent/analitico/assinaturas.py.
import {
  AGENDA_PADRAO_RESUMO,
  HORARIO_RESUMO_REGEX,
  TIPOS_RESUMO,
  problemaNaAgendaResumo,
} from '@frota/domain';
import { z } from 'zod';

export const itemAssinaturaSchema = z
  .object({
    tipo: z.enum(TIPOS_RESUMO),
    ativo: z.boolean(),
    /** HH:MM em Cuiabá. Sem ele: o que já estava gravado, ou o padrão do tipo. */
    horario: z.string().regex(HORARIO_RESUMO_REGEX, 'Use HH:MM.').optional(),
    /** Semanal: 1 (segunda) a 7 (domingo); mensal: 1 a 28; diário: null. */
    dia: z.number().int().nullable().optional(),
  })
  .superRefine((item, ctx) => {
    if (item.horario === undefined && item.dia === undefined) return;
    const padrao = AGENDA_PADRAO_RESUMO[item.tipo];
    const problema = problemaNaAgendaResumo({
      tipo: item.tipo,
      horario: item.horario ?? padrao.horario,
      dia: item.dia === undefined ? padrao.dia : item.dia,
    });
    if (problema) ctx.addIssue({ code: 'custom', path: ['dia'], message: problema });
  });
export type ItemAssinatura = z.output<typeof itemAssinaturaSchema>;

export const alterarAssinaturasSchema = z.object({
  itens: z
    .array(itemAssinaturaSchema)
    .min(1)
    .max(TIPOS_RESUMO.length)
    .refine((l) => new Set(l.map((i) => i.tipo)).size === l.length, 'Tipo repetido.'),
});
export type AlterarAssinaturas = z.output<typeof alterarAssinaturasSchema>;

export const assinaturaSchema = z.object({
  tipo: z.enum(TIPOS_RESUMO),
  titulo: z.string(),
  descricao: z.string(),
  ativo: z.boolean(),
  horario: z.string(),
  dia: z.number().int().nullable(),
  /** "Toda segunda às 08:00". */
  agenda: z.string(),
  /** false = o papel não permite mais assinar (só dá para desligar). */
  disponivel: z.boolean(),
  ultimoEnvioEm: z.date().nullable(),
});
export type Assinatura = z.output<typeof assinaturaSchema>;

export const assinaturasSchema = z.object({
  /** O que falta para o resumo chegar: telefone no cadastro e o SIM no WhatsApp. */
  whatsapp: z.object({ telefone: z.boolean(), consentimento: z.boolean() }),
  assinaturas: z.array(assinaturaSchema),
});
export type Assinaturas = z.output<typeof assinaturasSchema>;
