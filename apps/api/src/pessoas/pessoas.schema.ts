// Pessoa vista pelo agente de WhatsApp (contrato: apps/agent/agent/backend/modelos.py → Pessoa)
// e os telefones dela (telefones_pessoa): a pessoa entra no WhatsApp e no ERP pelo número.
// CPF e CNH saem SEMPRE mascarados (R1/LGPD): o agente não precisa do número.
import { PAPEIS, normalizarTelefoneE164 } from '@frota/domain';
import { z } from 'zod';
import { booleanoConsulta } from '../comum/consulta';

/** Aceita com ou sem DDI, com máscara; sai em E.164 (+5566999990001). */
export const telefoneE164Schema = z.string().transform((v, ctx) => {
  const e164 = normalizarTelefoneE164(v);
  if (!e164) {
    ctx.addIssue({ code: 'custom', message: 'Telefone inválido (use DDI + DDD + número)' });
    return z.NEVER;
  }
  return e164;
});

export const consultaPessoaSchema = z.object({
  /** WhatsApp ou telefone do login; com ou sem o nono dígito e com máscara. */
  telefone: telefoneE164Schema,
});
export type ConsultaPessoa = z.output<typeof consultaPessoaSchema>;

export const pessoaRespostaSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  /** O número pelo qual a pessoa foi achada (só dígitos com DDI, como o WhatsApp manda). */
  telefone: z.string().nullable(),
  email: z.string().nullable(),
  papel: z.enum(PAPEIS),
  filialId: z.uuid(),
  /** Mascarado: ***.982.247-**; null = cadastro sem CPF (vem assim do Prime). */
  cpf: z.string().nullable(),
  /** Mascarado: *******5678 */
  cnh: z.string().nullable(),
  /** AAAA-MM-DD */
  cnhValidade: z.string().nullable(),
  ativo: z.boolean(),
  cadastroBloqueado: z.boolean(),
  simulado: z.boolean(),
});
export type PessoaResposta = z.output<typeof pessoaRespostaSchema>;

export const telefoneRespostaSchema = z.object({
  id: z.uuid(),
  pessoaId: z.uuid(),
  /** E.164 (token de serviço ou `revelar` com escopo); senão mascarado: `(66) •••••-0001`. */
  telefone: z.string(),
  principal: z.boolean(),
  verificado: z.boolean(),
  criadoEm: z.date(),
});
export type TelefoneResposta = z.output<typeof telefoneRespostaSchema>;

export const novoTelefoneSchema = z.object({
  telefone: telefoneE164Schema,
  /** true = vira o principal (o anterior deixa de ser). */
  principal: z.boolean().default(false),
  verificado: z.boolean().default(false),
});
export type NovoTelefone = z.output<typeof novoTelefoneSchema>;

export const atualizarTelefoneSchema = z
  .object({
    /** Só aceita true: para trocar o principal, marque outro número. */
    principal: z.literal(true),
    verificado: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe principal ou verificado.');
export type AtualizarTelefone = z.output<typeof atualizarTelefoneSchema>;

// --- ficha da pessoa (tela de gestão) ---------------------------------------------------

export const consultaFichaSchema = z.object({
  /** Pede CPF, CNH e telefones sem máscara (só vale com `dados_pessoais:ler`; fica auditado). */
  revelar: booleanoConsulta.default(false),
});
export type ConsultaFicha = z.output<typeof consultaFichaSchema>;

export const fichaPessoaSchema = z.object({
  id: z.uuid(),
  nome: z.string(),
  papel: z.enum(PAPEIS),
  cargo: z.string().nullable(),
  filialId: z.uuid(),
  filial: z.string().nullable(),
  departamentoId: z.uuid().nullable(),
  departamento: z.string().nullable(),
  /** Mascarados salvo `revelar=true` com o escopo; null = cadastro sem o dado. */
  cpf: z.string().nullable(),
  cnh: z.string().nullable(),
  cnhValidade: z.string().nullable().describe('AAAA-MM-DD'),
  alertaCnh: z.object({
    situacao: z.enum(['vencido', 'vencendo', 'em_dia', 'sem_data']),
    dias: z.number().int().nullable(),
    motivo: z.string(),
  }),
  ativo: z.boolean(),
  cadastroBloqueado: z.boolean(),
  /** O principal primeiro. Número mascarado (`(66) •••••-0001`) sem `dados_pessoais:ler`. */
  telefones: z.array(
    z.object({
      id: z.uuid(),
      numero: z.string(),
      principal: z.boolean(),
      verificado: z.boolean(),
    }),
  ),
  /** Veículos em que a pessoa é condutora vinculada ou fixa. */
  veiculos: z.array(z.object({ id: z.uuid(), placa: z.string(), principal: z.boolean() })),
  /** Período de posse aberto (com quem o veículo está agora). */
  posseAtual: z.object({ veiculoId: z.uuid(), placa: z.string(), inicio: z.date() }).nullable(),
  /** true = a resposta veio sem máscara (pedido com escopo, auditado). */
  dadosVisiveis: z.boolean(),
  simulado: z.boolean(),
});
export type FichaPessoa = z.output<typeof fichaPessoaSchema>;
