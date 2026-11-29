// Cliente da API de veículos (lista de gestão, ficha, condutores, CRLV, revisão) e das rotas
// que a ficha consome (C2, checklists, abastecimentos, chamados, departamentos, pessoas). Roda
// só no servidor: o token do Logto não vai ao navegador. Toda resposta passa por zod (R7) e
// sai em camelCase.
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

const ref = z.object({ id: z.string(), nome: z.string() });
const data = z.coerce.date();

export const revisaoSchema = z.object({
  kmAlvo: z.number(),
  faltaKm: z.number(),
  dias: z.number().nullable(),
  dataEstimada: z.string().nullable(),
  base: z.enum(['programada', 'intervalo']),
  intervaloKm: z.number(),
  kmPorDia: z.number().nullable(),
  estimado: z.literal(true),
});
export type Revisao = z.output<typeof revisaoSchema>;

export const SITUACOES_CRLV = ['liberado', 'nao_liberado', 'sem_documento'] as const;
export const VENCIMENTOS_CRLV = ['em_dia', 'vence_em_breve', 'vencido', 'sem_documento'] as const;

const crlvResumoSchema = z.object({
  situacao: z.enum(SITUACOES_CRLV),
  vencimento: z.string().nullable(),
  situacaoVencimento: z.enum(VENCIMENTOS_CRLV),
});

export const veiculoGestaoSchema = z.object({
  id: z.string(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  ano: z.number().nullable(),
  situacao: z.string(),
  frota: z.enum(['propria', 'locada']),
  vinculo: z.enum(['proprio', 'locado', 'emprestado']).nullable(),
  cartaoStatus: z.enum(['liberado', 'bloqueado']),
  empresaId: z.string().nullable(),
  filial: ref,
  departamento: ref.nullable(),
  condutores: z.array(z.object({ pessoaId: z.string(), nome: z.string(), principal: z.boolean() })),
  kmAtual: z.number(),
  revisao: revisaoSchema,
  crlv: crlvResumoSchema,
});
export type VeiculoGestao = z.output<typeof veiculoGestaoSchema>;

export const crlvSchema = z.object({
  documentoId: z.string(),
  vencimento: z.string().nullable(),
  situacaoVencimento: z.enum(VENCIMENTOS_CRLV),
  exercicio: z.string().nullable(),
  liberado: z.boolean(),
  enviadoEm: data.nullable(),
  sha256: z.string().nullable(),
  mimetype: z.string().nullable(),
});
export type Crlv = z.output<typeof crlvSchema>;

export const fichaSchema = z.object({
  id: z.string(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  ano: z.number().nullable(),
  combustivel: z.string().nullable(),
  capacidadeTanqueL: z.number().nullable(),
  situacao: z.string(),
  frota: z.enum(['propria', 'locada']),
  vinculo: z.string().nullable(),
  cartaoStatus: z.enum(['liberado', 'bloqueado']),
  cartaoMotivo: z.string().nullable(),
  filial: ref,
  departamento: ref.nullable(),
  primeAtualizadoEm: data.nullable(),
  kmAtual: z.number(),
  kmNoMes: z.number().nullable(),
  consumoKmL: z.number().nullable(),
  gastoCombustivelMes: z.number(),
  abastecimentosMes: z.number(),
  revisao: revisaoSchema,
  crlv: crlvResumoSchema.extend({ documento: crlvSchema.nullable() }),
});
export type Ficha = z.output<typeof fichaSchema>;

export const condutorFichaSchema = z.object({
  pessoaId: z.string(),
  nome: z.string(),
  principal: z.boolean(),
  cargo: z.string().nullable(),
  departamento: z.string().nullable(),
  telefones: z.array(z.string()),
  cnhValidade: z.string().nullable(),
  cnhSituacao: z.enum(['valida', 'vence_30d', 'vencida', 'sem_dado']),
  checklists90d: z.number(),
  abastecimentos90d: z.number(),
});
export type CondutorFicha = z.output<typeof condutorFichaSchema>;

export const eventoSchema = z.object({
  em: data,
  tipo: z.enum(['checklist', 'abastecimento', 'chamado', 'auditoria']),
  texto: z.string(),
  href: z.string().optional(),
});
export type Evento = z.output<typeof eventoSchema>;

export const STATUS_C2 = [
  'entregue',
  'pendente',
  'vence_24h',
  'em_aprovacao',
  'bloqueado',
] as const;
export type StatusC2 = (typeof STATUS_C2)[number];

/** C2: uma linha por veículo (só o que a ficha e a lista usam). */
export const semanaSchema = z.object({
  veiculoId: z.string(),
  status: z.enum(STATUS_C2),
  prazo: data,
  ultimoChecklistEm: data.nullable(),
});
export type LinhaSemana = z.output<typeof semanaSchema>;

export const checklistSchema = z.object({
  id: z.string(),
  realizadoEm: data,
  condutorNome: z.string().nullable(),
  km: z.number().nullable(),
  itensNok: z.array(z.string()),
  prazoSituacao: z.string(),
  /** Recusa da gestão (prazo_situacao = recusado): aditivo, ausente vira null. */
  recusadoEm: data.nullish().transform((v) => v ?? null),
  motivoRecusa: z
    .string()
    .nullish()
    .transform((v) => v ?? null),
  revisao: z.string(),
  fotos: z.array(z.object({ sha256: z.string() })),
});
export type ChecklistResumo = z.output<typeof checklistSchema>;

export const abastecimentoSchema = z.object({
  id: z.string(),
  ocorridoEm: data,
  condutor: z.string().nullable(),
  posto: z.string(),
  litros: z.number(),
  precoLitro: z.number().nullable(),
  valor: z.number(),
  km: z.number().nullable(),
  status: z.enum(['aprovado', 'recusado']),
  motivoRecusa: z.string().nullable(),
  codigoBloqueio: z.string().nullable(),
});
export type AbastecimentoResumo = z.output<typeof abastecimentoSchema>;

/** C5 (protocolo, responsável, evidências) é aditivo: campo ausente vira null. */
export const chamadoSchema = z.object({
  id: z.string(),
  categoria: z.string(),
  abertoPor: z.string(),
  status: z.string(),
  responsavel: z.string().nullable(),
  abertoEm: data,
  protocolo: z
    .string()
    .nullish()
    .transform((v) => v ?? null),
  evidencias: z
    .array(z.unknown())
    .nullish()
    .transform((v) => (v ? v.length : null)),
});
export type ChamadoResumo = z.output<typeof chamadoSchema>;

export const departamentoSchema = z.object({ id: z.string(), nome: z.string() });
export type Departamento = z.output<typeof departamentoSchema>;
export const pessoaSchema = z.object({ id: z.string(), nome: z.string(), ativo: z.boolean() });
export type PessoaAtiva = z.output<typeof pessoaSchema>;

export interface FiltrosGestao {
  busca?: string;
  situacao?: string;
  filialId?: string;
}

const paraCamel = (chave: string) =>
  chave.replace(/_([a-z0-9])/g, (_, l: string) => l.toUpperCase());

/** Chaves snake_case da API → camelCase (recursivo). */
export function chavesParaCamel(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(chavesParaCamel);
  if (valor === null || typeof valor !== 'object') return valor;
  return Object.fromEntries(
    Object.entries(valor).map(([k, v]) => [paraCamel(k), chavesParaCamel(v)]),
  );
}

function mensagemDeErro(corpo: unknown): string | undefined {
  const { message, erros } = (corpo ?? {}) as {
    message?: string | string[];
    erros?: { mensagem: string }[];
  };
  if (Array.isArray(erros) && erros.length > 0) return erros.map((e) => e.mensagem).join(' ');
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : undefined;
}

const consulta = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
  const texto = q.toString();
  return texto ? `?${texto}` : '';
};

const id = (v: string) => encodeURIComponent(v);

/** Lista que o nível não pode ver (403) vira vazia: a ficha abre com o resto. */
async function vazioSem403<T>(ler: () => Promise<T[]>): Promise<T[]> {
  try {
    return await ler();
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) return [];
    throw e;
  }
}

export class VeiculosApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async gestao(f: FiltrosGestao = {}): Promise<VeiculoGestao[]> {
    const q = consulta({ busca: f.busca, situacao: f.situacao, filial_id: f.filialId });
    return z.array(veiculoGestaoSchema).parse(await this.json('GET', `/veiculos/gestao${q}`));
  }

  /** Id do veículo pela placa (links antigos usam a placa). null = não existe. */
  async idPorPlaca(placa: string): Promise<string | null> {
    try {
      const v = z
        .object({ id: z.string() })
        .parse(await this.json('GET', `/veiculos/placa/${id(placa)}`));
      return v.id;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return null;
      throw e;
    }
  }

  async ficha(veiculoId: string): Promise<Ficha> {
    return fichaSchema.parse(await this.json('GET', `/veiculos/${id(veiculoId)}/ficha`));
  }

  async condutores(veiculoId: string): Promise<CondutorFicha[]> {
    return z
      .array(condutorFichaSchema)
      .parse(await this.json('GET', `/veiculos/${id(veiculoId)}/condutores`));
  }

  async vincular(veiculoId: string, condutorIds: string[], principalId?: string) {
    return z.array(condutorFichaSchema).parse(
      await this.json('PUT', `/veiculos/${id(veiculoId)}/condutores`, {
        condutor_ids: condutorIds,
        ...(principalId ? { principal_id: principalId } : {}),
      }),
    );
  }

  async linhaDoTempo(veiculoId: string, limite = 25): Promise<Evento[]> {
    return z
      .array(eventoSchema)
      .parse(await this.json('GET', `/veiculos/${id(veiculoId)}/linha-do-tempo?limite=${limite}`));
  }

  async enviarCrlv(veiculoId: string, form: FormData): Promise<Crlv> {
    return crlvSchema.parse(await this.json('POST', `/veiculos/${id(veiculoId)}/crlv`, form));
  }

  async liberarCrlv(veiculoId: string, liberado: boolean): Promise<Crlv> {
    return crlvSchema.parse(
      await this.json('POST', `/veiculos/${id(veiculoId)}/crlv/liberar`, { liberado }),
    );
  }

  async salvarIntervalo(marca: string, modelo: string, intervaloKm: number) {
    await this.json('PUT', '/intervalos-revisao', { marca, modelo, intervalo_km: intervaloKm });
  }

  /** C2. Rota ausente (404) = sem dado: a tela mostra "—". */
  async semana(f: { veiculoId?: string; filialId?: string } = {}): Promise<LinhaSemana[]> {
    try {
      const q = consulta({ veiculo_id: f.veiculoId, filial_id: f.filialId });
      return z.array(semanaSchema).parse(await this.json('GET', `/checklists/semana${q}`));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return [];
      throw e;
    }
  }

  async checklists(veiculoId: string): Promise<ChecklistResumo[]> {
    return z
      .array(checklistSchema)
      .parse(
        await this.json('GET', `/checklists${consulta({ veiculo_id: veiculoId, limite: 50 })}`),
      );
  }

  /** Recusa um checklist enviado e pede um novo ao condutor (idempotente). */
  async recusarChecklist(checklistId: string, motivo: string) {
    return z
      .object({ id: z.string(), prazoSituacao: z.literal('recusado'), status: z.string() })
      .parse(await this.json('POST', `/checklists/${id(checklistId)}/recusar`, { motivo }));
  }

  /** Extrato do veículo; nível sem `abastecimentos:ler` (diretoria, #127) recebe 403 = lista vazia. */
  async abastecimentos(veiculoId: string): Promise<AbastecimentoResumo[]> {
    const q = consulta({ veiculo_id: veiculoId, limite: 100 });
    return vazioSem403(async () =>
      z.array(abastecimentoSchema).parse(await this.json('GET', `/abastecimentos${q}`)),
    );
  }

  /** Chamados do veículo; a diretoria não vê chamados (#127): 403 = lista vazia. */
  async chamados(veiculoId: string): Promise<ChamadoResumo[]> {
    const q = consulta({ veiculo_id: veiculoId, limite: 50 });
    return vazioSem403(async () =>
      z.array(chamadoSchema).parse(await this.json('GET', `/chamados${q}`)),
    );
  }

  async departamentos(): Promise<Departamento[]> {
    return z.array(departamentoSchema).parse(await this.json('GET', '/departamentos'));
  }

  async pessoasAtivas(filialId: string): Promise<PessoaAtiva[]> {
    const q = consulta({ filial_id: filialId, ativo: 'true', limite: 1000 });
    return z.array(pessoaSchema).parse(await this.json('GET', `/condutores${q}`));
  }

  private async requisitar(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
    const token = await this.obterToken();
    const multipart = corpo instanceof FormData;
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(corpo === undefined || multipart ? {} : { 'content-type': 'application/json' }),
        },
        body: corpo === undefined ? undefined : multipart ? corpo : JSON.stringify(corpo),
      });
    } catch {
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    if (!res.ok) {
      const json: unknown = await res.json().catch(() => ({}));
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return res;
  }

  private async json(metodo: string, caminho: string, corpo?: unknown): Promise<unknown> {
    const res = await this.requisitar(metodo, caminho, corpo);
    return chavesParaCamel(await res.json().catch(() => ({})));
  }
}

/** O que as abas da ficha mostram. */
export interface DadosAbas {
  condutores: CondutorFicha[];
  checklists: ChecklistResumo[];
  abastecimentos: AbastecimentoResumo[];
  chamados: ChamadoResumo[];
  eventos: Evento[];
}
