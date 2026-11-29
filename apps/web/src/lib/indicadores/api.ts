// Cliente do C3 (GET /indicadores/*). Roda só no servidor: o token do Logto não vai ao
// navegador. Resposta validada com zod (R7) e convertida de snake_case para camelCase.
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

const texto = z.string().nullable().optional().default(null);
const num = z.number();

export const linhaGastoSchema = z
  .object({
    mes: texto,
    empresa: texto,
    empresa_id: texto,
    cidade: texto,
    filial: texto,
    filial_id: texto,
    departamento: texto,
    departamento_id: texto,
    categoria: z.enum(['combustivel', 'manutencao', 'locacao']).nullable().optional().default(null),
    combustivel: texto,
    frota: z.enum(['propria', 'locada']).nullable().optional().default(null),
    valor: num,
    litros: num.nullable().optional().default(null),
    quantidade: num.nullable().optional().default(null),
  })
  .transform(({ empresa_id, filial_id, departamento_id, ...l }) => ({
    ...l,
    empresaId: empresa_id,
    filialId: filial_id,
    departamentoId: departamento_id,
  }));
export type LinhaGasto = z.output<typeof linhaGastoSchema>;

const origemSchema = z.enum(['planilha', 'simulado']);
export const gastosSchema = z.object({
  linhas: z.array(linhaGastoSchema),
  origem: z.object({
    combustivel: z.literal('prime'),
    manutencao: origemSchema,
    locacao: origemSchema,
  }),
});
export type Gastos = z.output<typeof gastosSchema>;

export const linhaBloqueioSchema = z
  .object({
    mes: texto,
    empresa: texto,
    empresa_id: texto,
    cidade: texto,
    filial: texto,
    filial_id: texto,
    departamento: texto,
    departamento_id: texto,
    regra: texto,
    regra_rotulo: texto,
    veiculo: texto,
    veiculo_id: texto,
    condutor: texto,
    condutor_id: texto,
    quantidade: num,
  })
  .transform(
    ({ empresa_id, filial_id, departamento_id, regra_rotulo, veiculo_id, condutor_id, ...l }) => ({
      ...l,
      empresaId: empresa_id,
      filialId: filial_id,
      departamentoId: departamento_id,
      regraRotulo: regra_rotulo,
      veiculoId: veiculo_id,
      condutorId: condutor_id,
    }),
  );
export type LinhaBloqueio = z.output<typeof linhaBloqueioSchema>;
export const bloqueiosSchema = z.object({ linhas: z.array(linhaBloqueioSchema) });
export type Bloqueios = z.output<typeof bloqueiosSchema>;

export const empresasSchema = z
  .object({
    meses: num,
    empresas: z.array(
      z
        .object({
          empresa_id: z.string(),
          empresa: z.string(),
          veiculos: num,
          ativos: num,
          proprios: num,
          locados: num,
          condutores: num,
          abastecimentos: num,
          bloqueios: num,
          gasto: num,
          media_mensal: num,
        })
        .transform(({ empresa_id, media_mensal, ...e }) => ({
          ...e,
          empresaId: empresa_id,
          mediaMensal: media_mensal,
        })),
    ),
  })
  .transform((r) => r);
export type ResumoEmpresas = z.output<typeof empresasSchema>;

export const opcoesSchema = z.object({
  empresas: z.array(z.object({ id: z.string(), codigo: z.string(), nome: z.string() })),
  filiais: z.array(
    z
      .object({
        id: z.string(),
        nome: z.string(),
        unidade_prime: z.string().nullable(),
        cidade: z.string(),
        empresa_id: z.string().nullable(),
      })
      .transform(({ unidade_prime, empresa_id, ...f }) => ({
        ...f,
        unidadePrime: unidade_prime,
        empresaId: empresa_id,
      })),
  ),
  departamentos: z.array(z.object({ id: z.string(), codigo: z.string(), nome: z.string() })),
});
export type OpcoesIndicadores = z.output<typeof opcoesSchema>;

/** Filtros comuns do C3 (camelCase aqui; viram snake_case na query). */
export interface ConsultaIndicadores {
  de: string;
  ate: string;
  empresa?: string[];
  cidade?: string;
  filialId?: string;
  departamento?: string;
}

/** Query string do C3 (`agrupar` + filtros, em snake_case). */
export function queryIndicadores(c: ConsultaIndicadores, agrupar?: string[]): string {
  const q = new URLSearchParams({ de: c.de, ate: c.ate });
  if (c.empresa?.length) q.set('empresa', c.empresa.join(','));
  if (c.cidade) q.set('cidade', c.cidade);
  if (c.filialId) q.set('filial_id', c.filialId);
  if (c.departamento) q.set('departamento', c.departamento);
  if (agrupar?.length) q.set('agrupar', agrupar.join(','));
  return q.toString();
}

export class IndicadoresApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async gastos(c: ConsultaIndicadores, agrupar: string[]): Promise<Gastos> {
    return gastosSchema.parse(
      await this.get(`/indicadores/gastos?${queryIndicadores(c, agrupar)}`),
    );
  }

  async bloqueios(c: ConsultaIndicadores, agrupar: string[]): Promise<Bloqueios> {
    return bloqueiosSchema.parse(
      await this.get(`/indicadores/bloqueios?${queryIndicadores(c, agrupar)}`),
    );
  }

  async empresas(de: string, ate: string): Promise<ResumoEmpresas> {
    return empresasSchema.parse(
      await this.get(`/indicadores/empresas?${queryIndicadores({ de, ate })}`),
    );
  }

  async opcoes(): Promise<OpcoesIndicadores> {
    return opcoesSchema.parse(await this.get('/indicadores/opcoes'));
  }

  private async get(caminho: string): Promise<unknown> {
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: 'GET',
        cache: 'no-store',
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
    } catch {
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      const { message } = (json ?? {}) as { message?: unknown };
      throw new ApiError(
        res.status,
        typeof message === 'string' ? message : `Falha na API (${res.status})`,
      );
    }
    return json;
  }
}
