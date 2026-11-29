// Cliente da API de empréstimos entre departamentos (F01, #45). Só no servidor: o token do
// Logto não vai ao navegador. Respostas validadas com zod (R7); a API fala snake_case e aqui
// tudo vira camelCase.
import { EMPRESTIMO_SITUACOES, NIVEIS_COMBUSTIVEL } from '@frota/domain';
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

const data = z.coerce.date();
const dataOpcional = z.coerce
  .date()
  .nullish()
  .transform((d) => d ?? null);
const opcao = z.object({ id: z.string(), nome: z.string() });
const pessoa = opcao.nullable();

export const ACOES = [
  'autorizar',
  'recusar',
  'designar_saida',
  'pedir_devolucao',
  'cancelar',
] as const;
export type Acao = (typeof ACOES)[number];

export const emprestimoSchema = z
  .object({
    id: z.string(),
    codigo: z.string(),
    criado_em: data,
    veiculo: z.object({ id: z.string(), placa: z.string(), modelo: z.string() }),
    filial: opcao,
    departamento_origem: opcao,
    filial_destino: opcao,
    departamento_destino: opcao,
    solicitante: pessoa,
    condutor: opcao,
    dias: z.number().int(),
    motivo: z.string(),
    situacao: z.enum(EMPRESTIMO_SITUACOES),
    motivo_recusa: z.string().nullable(),
    problema_novo: z.boolean(),
    saida_executor: pessoa,
    devolucao_executor: pessoa,
    devolucao_prevista_em: dataOpcional,
    acoes_permitidas: z.array(z.enum(ACOES)),
  })
  .transform((e) => ({
    id: e.id,
    codigo: e.codigo,
    criadoEm: e.criado_em,
    veiculo: e.veiculo,
    filial: e.filial,
    departamentoOrigem: e.departamento_origem,
    filialDestino: e.filial_destino,
    departamentoDestino: e.departamento_destino,
    solicitante: e.solicitante,
    condutor: e.condutor,
    dias: e.dias,
    motivo: e.motivo,
    situacao: e.situacao,
    motivoRecusa: e.motivo_recusa,
    problemaNovo: e.problema_novo,
    saidaExecutor: e.saida_executor,
    devolucaoExecutor: e.devolucao_executor,
    devolucaoPrevistaEm: e.devolucao_prevista_em,
    acoesPermitidas: e.acoes_permitidas,
  }));
export type Emprestimo = z.output<typeof emprestimoSchema>;

const nivel = z
  .enum(NIVEIS_COMBUSTIVEL)
  .nullish()
  .transform((n) => n ?? null);

const ladoSchema = z
  .object({
    feito_em: dataOpcional,
    por: z.string().nullable(),
    responsavel: z.string(),
    km: z.number().nullable(),
    nivel_combustivel: nivel,
    fotos: z.number().int(),
    problemas: z.array(z.string()),
    observacoes: z.string().nullable(),
    checklist_id: z.string().nullable(),
  })
  .transform((l) => ({
    feitoEm: l.feito_em,
    por: l.por,
    responsavel: l.responsavel,
    km: l.km,
    nivelCombustivel: l.nivel_combustivel,
    fotos: l.fotos,
    problemas: l.problemas,
    observacoes: l.observacoes,
    checklistId: l.checklist_id,
  }));
export type LadoChecklist = z.output<typeof ladoSchema>;

export const detalheSchema = z
  .object({
    saida: ladoSchema,
    devolucao: ladoSchema,
    diferenca: z
      .object({
        km_rodados: z.number(),
        combustivel: z.string(),
        problemas_novos: z.array(z.string()),
      })
      .nullable(),
    historico: z.array(z.object({ ocorrido_em: data, texto: z.string() })),
  })
  .transform((d) => ({
    saida: d.saida,
    devolucao: d.devolucao,
    diferenca: d.diferenca
      ? {
          kmRodados: d.diferenca.km_rodados,
          combustivel: d.diferenca.combustivel,
          problemasNovos: d.diferenca.problemas_novos,
        }
      : null,
    historico: d.historico.map((h) => ({ ocorridoEm: h.ocorrido_em, texto: h.texto })),
  }));

export type Detalhe = Emprestimo & z.output<typeof detalheSchema>;

export const veiculoDisponivelSchema = z.object({
  id: z.string(),
  placa: z.string(),
  modelo: z.string(),
  filial: opcao,
  departamento: opcao,
  bloqueado: z.boolean(),
});
export type VeiculoDisponivel = z.output<typeof veiculoDisponivelSchema>;

export const pessoaEquipeSchema = opcao;
export type PessoaEquipe = z.output<typeof pessoaEquipeSchema>;

export const tarefaSchema = z
  .object({
    emprestimo_id: z.string(),
    codigo: z.string(),
    etapa: z.enum(['saida', 'devolucao']),
    veiculo: z.object({
      id: z.string(),
      placa: z.string(),
      modelo: z.string(),
      km_atual: z.number(),
    }),
    departamento_origem: z.string(),
    departamento_destino: z.string(),
    responsavel: z.string().nullable(),
    km_minimo: z.number(),
    fotos_exigidas: z.array(
      z.object({ posicao: z.string(), rotulo: z.string(), instrucao: z.string() }),
    ),
    perguntas: z.array(z.object({ codigo: z.string(), rotulo: z.string() })),
  })
  .transform((t) => ({
    emprestimoId: t.emprestimo_id,
    codigo: t.codigo,
    etapa: t.etapa,
    veiculo: { id: t.veiculo.id, placa: t.veiculo.placa, modelo: t.veiculo.modelo },
    departamentoOrigem: t.departamento_origem,
    departamentoDestino: t.departamento_destino,
    responsavel: t.responsavel,
    kmMinimo: t.km_minimo,
    fotosExigidas: t.fotos_exigidas,
    perguntas: t.perguntas,
  }));
export type Tarefa = z.output<typeof tarefaSchema>;

export interface NovoPedido {
  veiculoId: string;
  paraDepartamentoId: string;
  condutorId: string;
  dias: number;
  motivo: string;
}

export interface FotoChecklistEmprestimo {
  posicao: string;
  base64: string;
  mimetype: string;
  sha256: string;
  capturadaEm: Date;
  latitude?: number | null;
  longitude?: number | null;
}

export interface NovoChecklistEmprestimo {
  etapa: 'saida' | 'devolucao';
  km: number | null;
  nivelCombustivel: string | null;
  respostas: { item: string; valor: 'sim' | 'nao' }[];
  observacoes: string | null;
  fotos: FotoChecklistEmprestimo[];
}

/** Erro da API com a lista de mensagens (validação do pedido e do checklist). */
export class EmprestimoApiError extends ApiError {
  constructor(
    status: number,
    message: string,
    readonly mensagens: string[],
  ) {
    super(status, message);
    this.name = 'EmprestimoApiError';
  }
}

/** `{ mensagens }` (regra do domínio), `{ erros: [{ mensagem }] }` (zod) ou `{ message }`. */
export function mensagensDoErro(corpo: unknown, status: number): string[] {
  const c = (corpo ?? {}) as { mensagens?: unknown; erros?: unknown; message?: unknown };
  if (Array.isArray(c.mensagens) && c.mensagens.length) return c.mensagens.map(String);
  if (Array.isArray(c.erros) && c.erros.length)
    return [
      ...new Set(
        c.erros.map((e) => String((e as { mensagem?: unknown }).mensagem ?? 'Dado inválido.')),
      ),
    ];
  if (Array.isArray(c.message)) return c.message.map(String);
  if (typeof c.message === 'string' && c.message) return [c.message];
  return [`Falha na API (${status})`];
}

export class EmprestimosApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async listar(): Promise<Emprestimo[]> {
    return emprestimoSchema.array().parse(await this.chamar('GET', '/emprestimos'));
  }

  async detalhe(id: string): Promise<Detalhe> {
    const corpo = await this.chamar('GET', `/emprestimos/${encodeURIComponent(id)}`);
    return { ...emprestimoSchema.parse(corpo), ...detalheSchema.parse(corpo) };
  }

  async disponiveis(paraDepartamentoId?: string): Promise<VeiculoDisponivel[]> {
    const q = paraDepartamentoId
      ? `?para_departamento_id=${encodeURIComponent(paraDepartamentoId)}`
      : '';
    return veiculoDisponivelSchema
      .array()
      .parse(await this.chamar('GET', `/emprestimos/veiculos-disponiveis${q}`));
  }

  async equipe(departamentoId: string, filialId?: string | null): Promise<PessoaEquipe[]> {
    const q = new URLSearchParams({ departamento_id: departamentoId });
    if (filialId) q.set('filial_id', filialId);
    return pessoaEquipeSchema.array().parse(await this.chamar('GET', `/emprestimos/equipe?${q}`));
  }

  async tarefas(): Promise<Tarefa[]> {
    return tarefaSchema.array().parse(await this.chamar('GET', '/emprestimos/tarefas'));
  }

  async pedir(p: NovoPedido): Promise<Emprestimo> {
    return emprestimoSchema.parse(
      await this.chamar('POST', '/emprestimos', {
        veiculo_id: p.veiculoId,
        para_departamento_id: p.paraDepartamentoId,
        condutor_id: p.condutorId,
        dias: p.dias,
        motivo: p.motivo,
      }),
    );
  }

  async autorizar(id: string, aprovado: boolean, motivo?: string): Promise<Emprestimo> {
    return emprestimoSchema.parse(
      await this.chamar('POST', `/emprestimos/${encodeURIComponent(id)}/autorizacao`, {
        aprovado,
        ...(motivo ? { motivo } : {}),
      }),
    );
  }

  async designar(
    id: string,
    etapa: 'saida' | 'devolucao',
    executorId: string,
  ): Promise<Emprestimo> {
    return emprestimoSchema.parse(
      await this.chamar('POST', `/emprestimos/${encodeURIComponent(id)}/designacao`, {
        etapa,
        executor_id: executorId,
      }),
    );
  }

  async cancelar(id: string): Promise<Emprestimo> {
    return emprestimoSchema.parse(
      await this.chamar('POST', `/emprestimos/${encodeURIComponent(id)}/cancelar`),
    );
  }

  async checklist(id: string, c: NovoChecklistEmprestimo): Promise<Emprestimo> {
    return emprestimoSchema.parse(
      await this.chamar('POST', `/emprestimos/${encodeURIComponent(id)}/checklist`, {
        etapa: c.etapa,
        km: c.km,
        nivel_combustivel: c.nivelCombustivel,
        respostas: c.respostas,
        observacoes: c.observacoes,
        fotos: c.fotos.map((f) => ({
          posicao: f.posicao,
          base64: f.base64,
          mimetype: f.mimetype,
          sha256: f.sha256,
          capturada_em: f.capturadaEm.toISOString(),
          latitude: f.latitude ?? null,
          longitude: f.longitude ?? null,
        })),
      }),
    );
  }

  private async chamar(metodo: string, caminho: string, corpo?: unknown): Promise<unknown> {
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch {
      throw new EmprestimoApiError(502, 'Não foi possível falar com a API. Ela está no ar?', []);
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      const mensagens = mensagensDoErro(json, res.status);
      throw new EmprestimoApiError(res.status, mensagens.join(' '), mensagens);
    }
    return json;
  }
}
