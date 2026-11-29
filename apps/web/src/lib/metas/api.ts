// Cliente da API de metas, Nota da Frota e diretoria (apps/api). Roda só no servidor: o
// token do Logto não vai ao navegador. Toda resposta passa por zod (R7) e vira camelCase aqui.
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

/** Erro do NestJS: `{ message }` e, na validação, `erros: [{ campo, mensagem }]`. */
function mensagemDeErro(corpo: unknown): string | undefined {
  const { message, erros } = (corpo ?? {}) as {
    message?: string | string[];
    erros?: { campo: string; mensagem: string }[];
  };
  if (Array.isArray(erros) && erros.length > 0) {
    return erros.map((e) => `${e.campo}: ${e.mensagem}`).join('; ');
  }
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : undefined;
}

export type Consulta = Record<string, string | undefined>;

export class IndicadoresApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async get<T extends z.ZodType>(caminho: string, schema: T, consulta: Consulta = {}) {
    const q = new URLSearchParams(
      Object.entries(consulta).filter((e): e is [string, string] => !!e[1]),
    ).toString();
    return schema.parse(await this.chamar('GET', `${caminho}${q ? `?${q}` : ''}`)) as z.output<T>;
  }

  async put<T extends z.ZodType>(caminho: string, corpo: unknown, schema: T) {
    return schema.parse(await this.chamar('PUT', caminho, corpo)) as z.output<T>;
  }

  async post<T extends z.ZodType>(caminho: string, corpo: unknown, schema: T) {
    return schema.parse(await this.chamar('POST', caminho, corpo)) as z.output<T>;
  }

  async patch<T extends z.ZodType>(caminho: string, corpo: unknown, schema: T) {
    return schema.parse(await this.chamar('PATCH', caminho, corpo)) as z.output<T>;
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
    if (!res.ok)
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    return json;
  }
}

// --- estrutura (opções dos filtros) -----------------------------------------------------

export const opcoesSchema = z
  .object({
    empresas: z.array(z.object({ id: z.string(), nome: z.string() })),
    filiais: z.array(
      z.object({
        id: z.string(),
        nome: z.string(),
        cidade: z.string(),
        empresa_id: z.string().nullable().optional(),
      }),
    ),
    departamentos: z.array(z.object({ id: z.string(), nome: z.string() })),
  })
  .transform((o) => ({
    empresas: o.empresas,
    filiais: o.filiais.map(({ empresa_id, ...f }) => ({ ...f, empresaId: empresa_id ?? null })),
    departamentos: o.departamentos,
  }));
export type OpcoesFiltro = z.output<typeof opcoesSchema>;

const listaEmpresas = opcoesSchema.in.shape.empresas;
const listaFiliais = opcoesSchema.in.shape.filiais;
const listaDepartamentos = opcoesSchema.in.shape.departamentos;

export async function obterOpcoes(api: IndicadoresApi): Promise<OpcoesFiltro> {
  const [empresas, filiais, departamentos] = await Promise.all([
    api.get('/empresas', listaEmpresas),
    api.get('/filiais', listaFiliais),
    api.get('/departamentos', listaDepartamentos),
  ]);
  return opcoesSchema.parse({ empresas, filiais, departamentos });
}

// --- metas ------------------------------------------------------------------------------

const numeroOuNulo = z.number().nullable();

export const metaSchema = z
  .object({
    id: z.string(),
    filial_id: z.string().nullable(),
    filial: z.string().nullable(),
    departamento_id: z.string().nullable(),
    departamento: z.string().nullable(),
    competencia_inicio: z.string(),
    combustivel_litros_mes: z.number(),
    manutencao_reais_mes: z.number(),
    custo_km_reais: z.number(),
    checklist_em_dia_pct: z.number(),
    padrao: z.boolean(),
    atualizado_por: z.string().nullable(),
    atualizado_em: z.string(),
    simulado: z.boolean().optional(),
  })
  .transform((m) => ({
    id: m.id,
    filialId: m.filial_id,
    filial: m.filial,
    departamentoId: m.departamento_id,
    departamento: m.departamento,
    competenciaInicio: m.competencia_inicio,
    combustivelLitrosMes: m.combustivel_litros_mes,
    manutencaoReaisMes: m.manutencao_reais_mes,
    custoKmReais: m.custo_km_reais,
    checklistEmDiaPct: m.checklist_em_dia_pct,
    padrao: m.padrao,
    simulado: m.simulado ?? false,
  }));
export type Meta = z.output<typeof metaSchema>;

export const origemSchema = z.object({
  combustivel: z.string(),
  manutencao: z.enum(['planilha', 'simulado']),
  locacao: z.enum(['planilha', 'simulado']),
});

export const linhaResultadoSchema = z
  .object({
    filial_id: z.string(),
    filial: z.string(),
    empresa: z.string().nullable(),
    cidade: z.string(),
    departamento_id: z.string().nullable(),
    departamento: z.string().nullable(),
    mes: z.string().regex(/^\d{4}-\d{2}$/),
    combustivel: z.object({
      meta_l: numeroOuNulo,
      realizado_l: z.number(),
      gasto: z.number(),
      pct: numeroOuNulo,
      por_tipo: z.record(z.string(), z.number()).default({}),
    }),
    manutencao: z.object({ meta: numeroOuNulo, realizado: z.number(), pct: numeroOuNulo }),
    custo_km: z.object({
      meta: numeroOuNulo,
      realizado: numeroOuNulo,
      pct: numeroOuNulo,
      km: z.number(),
      gasto: z.number(),
    }),
    checklists: z.object({
      meta_pct: z.number(),
      em_dia_pct: numeroOuNulo,
      em_dia: z.number(),
      total: z.number(),
    }),
  })
  .transform((l) => ({
    filialId: l.filial_id,
    filial: l.filial,
    empresa: l.empresa,
    cidade: l.cidade,
    departamentoId: l.departamento_id,
    departamento: l.departamento ?? 'Sem departamento',
    mes: l.mes,
    combustivel: {
      metaL: l.combustivel.meta_l,
      realizadoL: l.combustivel.realizado_l,
      gasto: l.combustivel.gasto,
      pct: l.combustivel.pct,
      porTipo: l.combustivel.por_tipo,
    },
    manutencao: l.manutencao,
    custoKm: l.custo_km,
    checklists: {
      metaPct: l.checklists.meta_pct,
      emDiaPct: l.checklists.em_dia_pct,
      emDia: l.checklists.em_dia,
      total: l.checklists.total,
    },
  }));
export type LinhaResultado = z.output<typeof linhaResultadoSchema>;

export const resultadoSchema = z.object({
  linhas: z.array(linhaResultadoSchema),
  origem: origemSchema,
  simulado: z.boolean().default(false),
});
export type ResultadoMetas = z.output<typeof resultadoSchema>;

// --- Nota da Frota ----------------------------------------------------------------------

export const FAIXAS_NOTA = ['boa', 'atencao', 'critica', 'sem_dados'] as const;
export type FaixaNotaApi = (typeof FAIXAS_NOTA)[number];

export const componenteNotaSchema = z.object({
  codigo: z.string(),
  rotulo: z.string(),
  valor: numeroOuNulo,
  peso: z.number(),
  pontos: z.number(),
  detalhe: z.string(),
});
export type ComponenteNotaApi = z.output<typeof componenteNotaSchema>;

const notaBase = {
  nota: numeroOuNulo,
  faixa: z.enum(FAIXAS_NOTA),
  componentes: z.array(componenteNotaSchema),
  motivo: z.string(),
};

export const notaRespostaSchema = z.object({
  periodo: z.object({ de: z.string(), ate: z.string() }),
  pesos: z.record(z.string(), z.number()),
  geral: z.object(notaBase),
  itens: z.array(
    z.object({
      chave: z.string(),
      rotulo: z.string(),
      empresa: z.string().nullable().optional(),
      ...notaBase,
    }),
  ),
});
export type NotaResposta = z.output<typeof notaRespostaSchema>;

export const metasListaSchema = z.array(metaSchema);
