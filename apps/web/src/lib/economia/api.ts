// Cliente de GET /indicadores/economia (F11). Só no servidor: o token do Logto não vai ao
// navegador. A resposta (snake_case) é validada com zod e vira camelCase aqui (R7).
import { PRODUTOS_POSTO } from '@frota/domain';
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

const numero = z.number().finite();

export const economiaSchema = z
  .object({
    de: z.string(),
    ate: z.string(),
    mes_cidade: z.string(),
    kpis: z.object({
      gasto: numero,
      economia_conservadora: numero,
      economia_maxima: numero,
      percentual_conservadora: numero,
      percentual_maxima: numero,
    }),
    por_mes: z.array(
      z.object({
        mes: z.string(),
        empresa: z.string(),
        gasto: numero,
        litros: numero,
        economia_conservadora: numero,
        economia_maxima: numero,
      }),
    ),
    por_cidade: z.array(
      z.object({
        cidade: z.string(),
        combustivel: z.enum(PRODUTOS_POSTO),
        litros_mes: numero,
        preco_medio_pago: numero,
        menor_preco_hoje: numero.nullable(),
        posto_mais_barato: z.string().nullable(),
        economia_mes: numero.nullable(),
      }),
    ),
    cobertura: z.object({
      abastecimentos_com_referencia: z.number().int(),
      total: z.number().int(),
    }),
  })
  .transform((r) => ({
    de: r.de,
    ate: r.ate,
    mesCidade: r.mes_cidade,
    kpis: {
      gasto: r.kpis.gasto,
      economiaConservadora: r.kpis.economia_conservadora,
      economiaMaxima: r.kpis.economia_maxima,
      percentualConservadora: r.kpis.percentual_conservadora,
      percentualMaxima: r.kpis.percentual_maxima,
    },
    porMes: r.por_mes.map((m) => ({
      mes: m.mes,
      empresa: m.empresa,
      gasto: m.gasto,
      litros: m.litros,
      economiaConservadora: m.economia_conservadora,
      economiaMaxima: m.economia_maxima,
    })),
    porCidade: r.por_cidade.map((c) => ({
      cidade: c.cidade,
      combustivel: c.combustivel,
      litrosMes: c.litros_mes,
      precoMedioPago: c.preco_medio_pago,
      menorPrecoHoje: c.menor_preco_hoje,
      postoMaisBarato: c.posto_mais_barato,
      economiaMes: c.economia_mes,
    })),
    cobertura: {
      comReferencia: r.cobertura.abastecimentos_com_referencia,
      total: r.cobertura.total,
    },
  }));
export type Economia = z.output<typeof economiaSchema>;

export interface FiltrosEconomia {
  de: string;
  ate: string;
  empresas?: string[];
  filialId?: string;
  departamentoId?: string;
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

export class EconomiaApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async obter(f: FiltrosEconomia): Promise<Economia> {
    const q = new URLSearchParams({ de: f.de, ate: f.ate });
    if (f.empresas?.length) q.set('empresa', f.empresas.join(','));
    if (f.filialId) q.set('filial_id', f.filialId);
    if (f.departamentoId) q.set('departamento', f.departamentoId);
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}/indicadores/economia?${q}`, {
        headers: token ? { authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
    } catch {
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return economiaSchema.parse(json);
  }
}
