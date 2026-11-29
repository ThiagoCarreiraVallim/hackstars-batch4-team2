// DTOs do cadastro (#44, protótipo v14): abas Novo cadastro, Pessoas e Veículos do /cadastro.
// Entrada em snake_case (o ZodPipe converte). Celular, placa e mm/aaaa validados com as regras
// de @frota/domain para a mensagem ser a mesma da tela.
import {
  COMBUSTIVEIS,
  CONTRATO_TIPOS,
  ERRO_MES_ANO,
  NIVEIS_CADASTRO,
  VEICULO_TIPOS,
  lerCelulares,
  lerPlaca,
  mesAnoParaData,
} from '@frota/domain';
import { z } from 'zod';

const texto = (max: number, vazio: string) => z.string().trim().min(1, vazio).max(max);

/** "mm/aaaa" → último dia do mês. */
const mesAno = (mensagem = ERRO_MES_ANO) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      const data = mesAnoParaData(v);
      if (!data) {
        ctx.addIssue({ code: 'custom', message: mensagem });
        return z.NEVER;
      }
      return data;
    });

/** "(65) 99999-0001; 65 98888-0002" ou lista → E.164 sem repetição. */
const celulares = z
  .union([z.string().max(200), z.array(z.string().max(30)).max(5)])
  .transform((v, ctx) => {
    const r = lerCelulares(Array.isArray(v) ? v.join(';') : v);
    if (!r.ok) {
      ctx.addIssue({ code: 'custom', message: r.mensagem });
      return z.NEVER;
    }
    return r.telefones;
  });

const placa = z.string().transform((v, ctx) => {
  const r = lerPlaca(v);
  if (!r.ok) {
    ctx.addIssue({ code: 'custom', message: r.mensagem });
    return z.NEVER;
  }
  return r.placa;
});

const pagina = z.coerce.number().int().min(1).default(1);

export const filtrosPessoasSchema = z.object({
  /** Nome, cargo, setor ou unidade. */
  busca: z.string().trim().max(80).optional(),
  pendencia: z.enum(['sem_celular', 'cnh_vencida']).optional(),
  pagina,
  porPagina: z.coerce.number().int().min(1).max(25).default(25),
});
export type FiltrosPessoas = z.output<typeof filtrosPessoasSchema>;

export const filtrosVeiculosCadastroSchema = z.object({
  /** Placa, modelo, setor ou unidade. */
  busca: z.string().trim().max(80).optional(),
  pagina,
  porPagina: z.coerce.number().int().min(1).max(25).default(25),
});
export type FiltrosVeiculosCadastro = z.output<typeof filtrosVeiculosCadastroSchema>;

const camposPessoa = {
  nome: texto(100, 'Informe o nome.'),
  cargo: z.string().trim().max(80).nullable(),
  papel: z.enum(NIVEIS_CADASTRO),
  filialId: z.uuid('Escolha a filial.'),
  /** Setor (subunidade) da pessoa. */
  setorId: z.uuid().nullable(),
  /** Gestor de filial: departamentos que ele acompanha (C4, `usuario_departamentos`). */
  setorIds: z.array(z.uuid()).max(20),
  celulares,
  cnhValidade: mesAno('Validade da CNH no formato mm/aaaa.').nullable(),
};

export const MSG_SETOR_DO_GESTOR = 'Marque pelo menos um setor para o gestor.';

function exigirSetorDoGestor(v: { papel?: string; setorIds?: string[] }, ctx: z.RefinementCtx) {
  if (v.papel === 'gestor_filial' && !v.setorIds?.length) {
    ctx.addIssue({ code: 'custom', path: ['setorIds'], message: MSG_SETOR_DO_GESTOR });
  }
}

export const criarPessoaSchema = z
  .object({
    ...camposPessoa,
    cargo: camposPessoa.cargo.default(null),
    setorId: camposPessoa.setorId.default(null),
    setorIds: camposPessoa.setorIds.default([]),
    cnhValidade: camposPessoa.cnhValidade.default(null),
    /** Condutor: vira o condutor fixo do veículo. */
    veiculoId: z.uuid().nullable().default(null),
    cotaLitrosMes: z.number().positive().max(2000).nullable().default(null),
  })
  .superRefine(exigirSetorDoGestor)
  .superRefine((v, ctx) => {
    if (!v.celulares.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['celulares'],
        message: 'Informe pelo menos um celular.',
      });
    }
  });
export type CriarPessoa = z.output<typeof criarPessoaSchema>;

/**
 * Correção (aba Pessoas): só o que veio muda. `celulares` substitui a lista inteira; `setorIds`
 * vazio mantém os setores atuais (quem vira gestor precisa marcar: o service confere).
 */
export const corrigirPessoaSchema = z
  .object(camposPessoa)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type CorrigirPessoa = z.output<typeof corrigirPessoaSchema>;

const camposVeiculo = {
  placa,
  marca: texto(60, 'Informe a marca.'),
  modelo: texto(80, 'Informe o modelo.'),
  tipo: z.enum(VEICULO_TIPOS).nullable(),
  combustivel: z.enum(COMBUSTIVEIS),
  capacidadeTanqueL: z
    .number({ message: 'Informe a capacidade do tanque.' })
    .positive('Informe a capacidade do tanque.')
    .max(500),
  filialId: z.uuid('Escolha a filial.'),
  setorId: z.uuid().nullable(),
  /** Próprio ou a locadora (contrato vigente). */
  contrato: z.enum(CONTRATO_TIPOS),
  kmAtual: z.number().int().min(0).max(5_000_000),
  crlvDisponivel: z.boolean(),
  crlvValidade: mesAno('Validade do CRLV no formato mm/aaaa.').nullable(),
};

function exigirValidadeCrlv(
  v: { crlvDisponivel?: boolean; crlvValidade?: Date | null },
  ctx: z.RefinementCtx,
) {
  if (v.crlvDisponivel && v.crlvValidade === null) {
    ctx.addIssue({
      code: 'custom',
      path: ['crlvValidade'],
      message: 'Validade do CRLV no formato mm/aaaa.',
    });
  }
}

export const criarVeiculoCadastroSchema = z
  .object({
    ...camposVeiculo,
    tipo: camposVeiculo.tipo.default(null),
    setorId: camposVeiculo.setorId.default(null),
    contrato: camposVeiculo.contrato.default('proprio'),
    kmAtual: camposVeiculo.kmAtual.default(0),
    crlvDisponivel: camposVeiculo.crlvDisponivel.default(false),
    crlvValidade: camposVeiculo.crlvValidade.default(null),
    condutorId: z.uuid().nullable().default(null),
    cotaLitrosMes: z.number().positive().max(5000).nullable().default(null),
  })
  .superRefine(exigirValidadeCrlv);
export type CriarVeiculoCadastro = z.output<typeof criarVeiculoCadastroSchema>;

export const corrigirVeiculoSchema = z
  .object(camposVeiculo)
  .partial()
  .superRefine(exigirValidadeCrlv)
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo.');
export type CorrigirVeiculo = z.output<typeof corrigirVeiculoSchema>;

export const registroSchema = z.object({
  limite: z.coerce.number().int().min(1).max(50).default(8),
});
