// Aba "Ordens de serviço" da tela de chamados: OS cadastradas à mão pela gestão (decisão do
// cliente, 28/11), lidas e gravadas em /ordens-servico da API. A OS liga o serviço ao veículo.
import type { ORDEM_SERVICO_SITUACOES } from '@frota/domain';
import { ORDEM_SERVICO_TIPOS, PRIORIDADES, diaEmMt, placaSchema } from '@frota/domain';
import { ZodError, z } from 'zod';
import { ApiError, type NovaOrdemServico, type OperacaoApi, type OrdemServico } from './api';

export const TIPO_OS_ROTULOS: Record<(typeof ORDEM_SERVICO_TIPOS)[number], string> = {
  manutencao: 'Manutenção',
  servico_cliente: 'Serviço ao cliente',
  vistoria: 'Vistoria',
  outro: 'Outro',
};

export const SITUACAO_OS: Record<
  (typeof ORDEM_SERVICO_SITUACOES)[number],
  { rotulo: string; variante: 'info' | 'atencao' | 'ok' | 'neutro' }
> = {
  aberta: { rotulo: 'Aberta', variante: 'info' },
  em_execucao: { rotulo: 'Em execução', variante: 'atencao' },
  aguardando_peca: { rotulo: 'Aguardando peça', variante: 'atencao' },
  concluida: { rotulo: 'Concluída', variante: 'ok' },
  cancelada: { rotulo: 'Cancelada', variante: 'neutro' },
};

export const PRIORIDADE_OS_ROTULOS: Record<(typeof PRIORIDADES)[number], string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  critica: 'Crítica',
};

const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .transform((v) => v || null);

const inteiroOpcional = z
  .string()
  .trim()
  .transform((v) => v.replace(/\D/g, ''))
  .transform((v) => (v ? Number(v) : null))
  .pipe(z.number().int().max(5_000_000, 'Hodômetro inválido.').nullable());

const valorOpcional = z
  .string()
  .trim()
  .transform((v) => v.replace(/\./g, '').replace(',', '.'))
  .transform((v) => (v ? Number(v) : null))
  .pipe(
    z
      .number({ error: 'Valor inválido.' })
      .nonnegative('O valor não pode ser negativo.')
      .max(10_000_000, 'Valor alto demais.')
      .nullable(),
  );

/** Entrada do formulário (strings do FormData). Mensagens em pt-BR para a tela. */
export const entradaOsSchema = z.object({
  placa: placaSchema,
  tipo: z.enum(ORDEM_SERVICO_TIPOS, { error: 'Escolha o tipo da OS.' }),
  prioridade: z.enum(PRIORIDADES, { error: 'Escolha a prioridade.' }),
  titulo: z
    .string()
    .trim()
    .min(3, 'Descreva o serviço (mínimo 3 letras).')
    .max(200, 'Use no máximo 200 caracteres.'),
  descricao: opcional(4000),
  prestador: opcional(200),
  km: inteiroOpcional,
  valorPrevisto: valorOpcional,
  prazo: z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(z.iso.date({ error: 'Data inválida.' }).nullable()),
});
export type EntradaOs = z.output<typeof entradaOsSchema>;
export type ErrosOs = Partial<Record<keyof z.input<typeof entradaOsSchema>, string>>;

export type ResultadoOs =
  { ok: true; os: OrdemServico } | { ok: false; erros?: ErrosOs; mensagem?: string };

/** Erros do zod por campo (o primeiro de cada um). */
function errosPorCampo(e: ZodError): ErrosOs {
  const erros: Record<string, string> = {};
  for (const i of e.issues) erros[String(i.path[0])] ??= i.message;
  return erros;
}

/** Corpo do POST /ordens-servico a partir da entrada validada. */
export function corpoOs(e: EntradaOs, veiculoId: string): NovaOrdemServico {
  return {
    tipo: e.tipo,
    prioridade: e.prioridade,
    titulo: e.titulo,
    veiculo_id: veiculoId,
    descricao: e.descricao,
    prestador: e.prestador,
    km: e.km,
    valor_previsto: e.valorPrevisto,
    prazo: e.prazo,
  };
}

/** Valida o formulário, acha o veículo pela placa (na área da sessão) e grava na API. */
export async function cadastrarOs(
  api: Pick<OperacaoApi, 'veiculoPorPlaca' | 'criarOrdemServico'>,
  campos: Record<string, string>,
): Promise<ResultadoOs> {
  const r = entradaOsSchema.safeParse(campos);
  if (!r.success) return { ok: false, erros: errosPorCampo(r.error) };
  try {
    const veiculo = await api.veiculoPorPlaca(r.data.placa);
    if (!veiculo) return { ok: false, erros: { placa: 'Placa não encontrada na sua frota.' } };
    return { ok: true, os: await api.criarOrdemServico(corpoOs(r.data, veiculo.id)) };
  } catch (e) {
    if (e instanceof ApiError) {
      return {
        ok: false,
        mensagem:
          e.status === 403
            ? 'Seu perfil não pode cadastrar OS.'
            : `A API recusou a OS: ${e.message}`,
      };
    }
    throw e;
  }
}

/** "Hoje" em Mato Grosso como AAAA-MM-DD (mínimo do prazo no formulário). */
export const hojeMt = (agora = new Date()) => new Date(diaEmMt(agora)).toISOString().slice(0, 10);

export type CargaOrdens =
  { ok: true; ordens: OrdemServico[] } | { ok: false; proibido: boolean; erro: string };

/** Lista da aba. Falha da API ou resposta fora do contrato vira o cartão de erro. */
export async function carregarOrdens(
  api: Pick<OperacaoApi, 'ordensServico'>,
): Promise<CargaOrdens> {
  try {
    return { ok: true, ordens: await api.ordensServico() };
  } catch (e) {
    if (e instanceof ApiError) {
      return { ok: false, proibido: e.status === 403, erro: e.message };
    }
    if (e instanceof ZodError) {
      return { ok: false, proibido: false, erro: 'A API respondeu fora do formato esperado.' };
    }
    throw e;
  }
}
