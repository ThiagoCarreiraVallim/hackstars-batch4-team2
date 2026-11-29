// Cliente da API (apps/api) para as telas de operação e pessoas da gestão: ordens de
// serviço, ficha da pessoa e filiais do topo. Roda só no servidor: o token do Logto não vai ao
// navegador. Toda resposta passa pelo zod (R7) e o snake_case da API (ADR 0005) vira camelCase
// aqui. CPF, CNH e telefones já chegam mascarados da API sem `dados_pessoais:ler` (R1).
import { ORDEM_SERVICO_SITUACOES, ORDEM_SERVICO_TIPOS, PAPEIS, PRIORIDADES } from '@frota/domain';
import { z } from 'zod';
import { ApiError, mensagemDeErro } from '../usuarios/api';

export { ApiError };

const dataHora = z.iso.datetime({ offset: true });
const dia = z.iso.date();

export const ordemServicoSchema = z
  .object({
    id: z.string(),
    codigo: z.string(),
    tipo: z.enum(ORDEM_SERVICO_TIPOS),
    situacao: z.enum(ORDEM_SERVICO_SITUACOES),
    prioridade: z.enum(PRIORIDADES),
    veiculo_id: z.string().nullable(),
    placa: z.string().nullable(),
    chamado_id: z.string().nullable(),
    chamado_protocolo: z.string().nullable(),
    titulo: z.string(),
    descricao: z.string().nullable(),
    prestador: z.string().nullable(),
    km: z.number().int().nullable(),
    valor_previsto: z.number().nullable(),
    valor_final: z.number().nullable(),
    aberta_em: dataHora,
    prazo: dia.nullable(),
    criado_por: z.string(),
    criado_por_nome: z.string().nullable(),
  })
  .transform((o) => ({
    id: o.id,
    codigo: o.codigo,
    tipo: o.tipo,
    situacao: o.situacao,
    prioridade: o.prioridade,
    veiculoId: o.veiculo_id,
    placa: o.placa,
    chamadoId: o.chamado_id,
    chamadoProtocolo: o.chamado_protocolo,
    titulo: o.titulo,
    descricao: o.descricao,
    prestador: o.prestador,
    km: o.km,
    valorPrevisto: o.valor_previsto,
    valorFinal: o.valor_final,
    abertaEm: o.aberta_em,
    prazo: o.prazo,
    /** Nome de quem abriu; sem nome (ex.: token de serviço), "Sistema". */
    criadoPor: o.criado_por_nome ?? (o.criado_por === 'servico' ? 'Sistema' : 'Gestão de frota'),
  }));
export type OrdemServico = z.output<typeof ordemServicoSchema>;

/** Corpo do POST /ordens-servico (já em snake_case). */
export interface NovaOrdemServico {
  tipo: (typeof ORDEM_SERVICO_TIPOS)[number];
  prioridade: (typeof PRIORIDADES)[number];
  titulo: string;
  veiculo_id: string;
  descricao: string | null;
  prestador: string | null;
  km: number | null;
  valor_previsto: number | null;
  prazo: string | null;
}

const alertaSchema = z.object({
  situacao: z.enum(['vencido', 'vencendo', 'em_dia', 'sem_data']),
  dias: z.number().int().nullable(),
  motivo: z.string(),
});

export const fichaPessoaSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    papel: z.enum(PAPEIS),
    cargo: z.string().nullable(),
    filial_id: z.string(),
    filial: z.string().nullable(),
    departamento: z.string().nullable(),
    cpf: z.string().nullable(),
    cnh: z.string().nullable(),
    cnh_validade: dia.nullable(),
    alerta_cnh: alertaSchema,
    ativo: z.boolean(),
    cadastro_bloqueado: z.boolean(),
    telefones: z.array(
      z.object({
        id: z.string(),
        numero: z.string(),
        principal: z.boolean(),
        verificado: z.boolean(),
      }),
    ),
    veiculos: z.array(z.object({ id: z.string(), placa: z.string(), principal: z.boolean() })),
    posse_atual: z
      .object({ veiculo_id: z.string(), placa: z.string(), inicio: dataHora })
      .nullable(),
    dados_visiveis: z.boolean(),
  })
  .transform((p) => ({
    id: p.id,
    nome: p.nome,
    papel: p.papel,
    cargo: p.cargo,
    filialId: p.filial_id,
    filial: p.filial,
    departamento: p.departamento,
    cpf: p.cpf,
    cnh: p.cnh,
    cnhValidade: p.cnh_validade,
    alertaCnh: p.alerta_cnh,
    ativo: p.ativo,
    cadastroBloqueado: p.cadastro_bloqueado,
    telefones: p.telefones,
    veiculos: p.veiculos,
    posseAtual: p.posse_atual
      ? {
          veiculoId: p.posse_atual.veiculo_id,
          placa: p.posse_atual.placa,
          inicio: p.posse_atual.inicio,
        }
      : null,
    dadosVisiveis: p.dados_visiveis,
  }));
export type FichaPessoa = z.output<typeof fichaPessoaSchema>;

const filialSchema = z.object({ id: z.string(), nome: z.string() });
export type FilialResumo = z.output<typeof filialSchema>;

const veiculoSchema = z.object({ id: z.string(), placa: z.string() });

const id = (v: string) => encodeURIComponent(v);

export class OperacaoApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  /** OS mais recentes primeiro (a API já aplica o escopo C4 da sessão). */
  async ordensServico(limite = 200): Promise<OrdemServico[]> {
    return z
      .array(ordemServicoSchema)
      .parse(await this.chamar('GET', `/ordens-servico?limite=${limite}`));
  }

  async criarOrdemServico(corpo: NovaOrdemServico): Promise<OrdemServico> {
    return ordemServicoSchema.parse(await this.chamar('POST', '/ordens-servico', corpo));
  }

  /** null = placa fora da frota ou da área da sessão (404). */
  async veiculoPorPlaca(placa: string): Promise<{ id: string; placa: string } | null> {
    try {
      return veiculoSchema.parse(await this.chamar('GET', `/veiculos/placa/${id(placa)}`));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  /** `revelar` só tem efeito com `dados_pessoais:ler` (a API decide e audita). */
  async fichaPessoa(pessoaId: string, revelar = false): Promise<FichaPessoa> {
    const q = revelar ? '?revelar=true' : '';
    return fichaPessoaSchema.parse(await this.chamar('GET', `/pessoas/${id(pessoaId)}${q}`));
  }

  /** Filiais da área da sessão (C4). */
  async filiais(): Promise<FilialResumo[]> {
    return z.array(filialSchema).parse(await this.chamar('GET', '/filiais'));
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
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return json;
  }
}
