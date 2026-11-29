// Cliente da API de chamados (contrato C5, apps/api). Roda só no servidor: o token do Logto
// não vai ao navegador. Toda resposta passa pelo zod antes de ser usada (R7) e o snake_case da
// API (ADR 0005) vira camelCase aqui.
import {
  CHAMADO_STATUS,
  ETAPAS_CHAMADO,
  ETAPAS_KANBAN,
  EVIDENCIA_TIPOS,
  PRIORIDADES,
  type EtapaChamado,
  type EtapaKanban,
  type ResponsavelChamado,
} from '@frota/domain';
import { z } from 'zod';
import { ApiError, mensagemDeErro } from '../usuarios/api';

export { ApiError };

const dataHora = z.iso.datetime({ offset: true });
const etapa = z.enum(ETAPAS_CHAMADO);

export const CANAIS_CHAMADO = ['whatsapp', 'formulario', 'web'] as const;
export type CanalChamado = (typeof CANAIS_CHAMADO)[number];

const evidenciaSchema = z
  .object({
    id: z.string(),
    tipo: z.enum(EVIDENCIA_TIPOS),
    nome: z.string(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/i),
    mimetype: z.string(),
    tamanho_bytes: z.number().int().nonnegative(),
    criado_em: dataHora,
  })
  .transform(({ tamanho_bytes, criado_em, ...resto }) => ({
    ...resto,
    tamanhoBytes: tamanho_bytes,
    criadoEm: criado_em,
  }));
export type EvidenciaChamado = z.output<typeof evidenciaSchema>;

const eventoSchema = z
  .object({
    em: dataHora,
    ator_nome: z.string().nullable(),
    de_etapa: etapa.nullable(),
    para_etapa: etapa.nullable(),
    responsavel: z.string().nullable(),
    texto: z.string(),
  })
  .transform(({ ator_nome, de_etapa, para_etapa, ...resto }) => ({
    ...resto,
    atorNome: ator_nome,
    deEtapa: de_etapa,
    paraEtapa: para_etapa,
  }));
export type EventoChamado = z.output<typeof eventoSchema>;

export const chamadoSchema = z
  .object({
    id: z.string(),
    veiculo_id: z.string().nullable(),
    aberto_por: z.string(),
    canal: z.enum(CANAIS_CHAMADO),
    categoria: z.string(),
    prioridade: z.enum(PRIORIDADES),
    status: z.enum(CHAMADO_STATUS),
    sla_horas: z.number().nullable(),
    responsavel: z.string().nullable(),
    descricao: z.string(),
    aberto_em: dataHora,
    resolvido_em: dataHora.nullable(),
    atendimento_id: z.string().nullable(),
    tem_foto: z.boolean(),
    simulado: z.boolean(),
    protocolo: z.string(),
    etapa,
    categoria_id: z.string().nullable(),
    categoria_nome: z.string().nullable(),
    prazo_dias: z.number().int().nonnegative(),
    prazo_em: dataHora,
    em_tratamento_em: dataHora.nullable(),
    atrasado: z.boolean(),
    autor: z.object({ pessoa_id: z.string(), nome: z.string() }).nullable(),
    placa: z.string().nullable(),
    filial_id: z.string().nullable(),
    departamento_id: z.string().nullable(),
    evidencias: z.array(evidenciaSchema),
    historico: z.array(eventoSchema),
  })
  .transform((c) => ({
    id: c.id,
    protocolo: c.protocolo,
    etapa: c.etapa,
    status: c.status,
    veiculoId: c.veiculo_id,
    placa: c.placa,
    abertoPor: c.aberto_por,
    autor: c.autor ? { pessoaId: c.autor.pessoa_id, nome: c.autor.nome } : null,
    canal: c.canal,
    categoria: c.categoria,
    categoriaId: c.categoria_id,
    categoriaNome: c.categoria_nome,
    prioridade: c.prioridade,
    slaHoras: c.sla_horas,
    prazoDias: c.prazo_dias,
    prazoEm: c.prazo_em,
    atrasado: c.atrasado,
    responsavel: c.responsavel,
    descricao: c.descricao,
    abertoEm: c.aberto_em,
    emTratamentoEm: c.em_tratamento_em,
    resolvidoEm: c.resolvido_em,
    atendimentoId: c.atendimento_id,
    temFoto: c.tem_foto,
    simulado: c.simulado,
    filialId: c.filial_id,
    departamentoId: c.departamento_id,
    evidencias: c.evidencias,
    historico: c.historico,
  }));
export type Chamado = z.output<typeof chamadoSchema>;

const categoriaSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    prazo_dias: z.number().int().nonnegative(),
    prioridade: z.enum(PRIORIDADES),
    evidencia_obrigatoria: z.boolean(),
  })
  .transform(({ prazo_dias, evidencia_obrigatoria, ...resto }) => ({
    ...resto,
    prazoDias: prazo_dias,
    evidenciaObrigatoria: evidencia_obrigatoria,
  }));
export type CategoriaChamadoApi = z.output<typeof categoriaSchema>;

const filialSchema = z.object({
  id: z.string(),
  nome: z.string(),
  cidade: z.string().nullable().optional(),
  uf: z.string().nullable().optional(),
});
export type FilialOpcao = z.output<typeof filialSchema>;

const departamentoSchema = z.object({ id: z.string(), codigo: z.string(), nome: z.string() });
export type DepartamentoOpcao = z.output<typeof departamentoSchema>;

export interface FiltrosChamados {
  etapa?: EtapaChamado;
  atrasado?: boolean;
  responsavel?: string;
  filialId?: string;
  departamentoId?: string;
  /** `aberto_em >= desde` (ou `resolvido_em` para a etapa resolvido). */
  desde?: Date;
  veiculoId?: string;
  abertoPor?: string;
  status?: (typeof CHAMADO_STATUS)[number];
  atendimentoId?: string;
  /** 1 a 500; a API usa 100 se faltar. */
  limite?: number;
  offset?: number;
}

export interface AlteracaoChamado {
  status?: EtapaKanban;
  responsavel?: ResponsavelChamado;
  observacao?: string;
}

export interface ArquivoEvidencia {
  bytes: ArrayBuffer;
  contentType: string;
  /** `content-disposition` da API, quando vier (nome do arquivo). */
  contentDisposition: string | null;
}

/** Monta a query do `GET /chamados` (nomes em snake_case, só o que veio preenchido). */
export function queryChamados(f: FiltrosChamados): string {
  const q = new URLSearchParams();
  const por = (chave: string, valor: string | number | boolean | undefined) => {
    if (valor !== undefined && valor !== '') q.set(chave, String(valor));
  };
  por('etapa', f.etapa);
  por('atrasado', f.atrasado);
  por('responsavel', f.responsavel);
  por('filial_id', f.filialId);
  por('departamento_id', f.departamentoId);
  por('desde', f.desde?.toISOString());
  por('veiculo_id', f.veiculoId);
  por('aberto_por', f.abertoPor);
  por('status', f.status);
  por('atendimento_id', f.atendimentoId);
  por('limite', f.limite);
  por('offset', f.offset);
  return q.toString();
}

const ETAPAS_PATCH = new Set<string>(ETAPAS_KANBAN);

export class ChamadosApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async listar(filtros: FiltrosChamados = {}): Promise<Chamado[]> {
    const q = queryChamados(filtros);
    return z.array(chamadoSchema).parse(await this.json('GET', `/chamados${q ? `?${q}` : ''}`));
  }

  async buscar(id: string): Promise<Chamado> {
    return chamadoSchema.parse(await this.json('GET', `/chamados/${encodeURIComponent(id)}`));
  }

  async categorias(): Promise<CategoriaChamadoApi[]> {
    return z.array(categoriaSchema).parse(await this.json('GET', '/chamados/categorias'));
  }

  async atualizar(id: string, dados: AlteracaoChamado): Promise<Chamado> {
    if (dados.status !== undefined && !ETAPAS_PATCH.has(dados.status)) {
      throw new ApiError(400, 'Etapa inválida.');
    }
    return chamadoSchema.parse(
      await this.json('PATCH', `/chamados/${encodeURIComponent(id)}`, dados),
    );
  }

  async arquivoEvidencia(id: string, evidenciaId: string): Promise<ArquivoEvidencia> {
    const res = await this.requisitar(
      'GET',
      `/chamados/${encodeURIComponent(id)}/evidencias/${encodeURIComponent(evidenciaId)}/arquivo`,
    );
    return {
      bytes: await res.arrayBuffer(),
      contentType: res.headers.get('content-type') ?? 'application/octet-stream',
      contentDisposition: res.headers.get('content-disposition'),
    };
  }

  async filiais(): Promise<FilialOpcao[]> {
    return z.array(filialSchema).parse(await this.json('GET', '/filiais'));
  }

  async departamentos(): Promise<DepartamentoOpcao[]> {
    return z.array(departamentoSchema).parse(await this.json('GET', '/departamentos'));
  }

  private async json(metodo: string, caminho: string, corpo?: unknown): Promise<unknown> {
    const res = await this.requisitar(metodo, caminho, corpo);
    return res.json().catch(() => ({}));
  }

  private async requisitar(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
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
    if (!res.ok) {
      const erro: unknown = await res.json().catch(() => ({}));
      throw new ApiError(res.status, mensagemDeErro(erro) ?? `Falha na API (${res.status})`);
    }
    return res;
  }
}
