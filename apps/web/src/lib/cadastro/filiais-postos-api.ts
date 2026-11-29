// Cliente da API para as abas Filiais e Postos e preços do Cadastro (#70). Só no servidor
// (o token do Logto não vai ao navegador). Respostas validadas com zod (R7); a API fala
// snake_case e o mapeamento para camelCase fica aqui.
import { ORIGENS_PRECO, PRODUTOS_POSTO, SELOS_POSTO, type ProdutoPosto } from '@frota/domain';
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

const empresaSchema = z.object({ id: z.string(), nome: z.string() });
export type EmpresaCadastro = z.output<typeof empresaSchema>;

const filialSchema = z
  .object({
    id: z.string(),
    empresa_id: z.string().nullable(),
    nome: z.string(),
    cidade: z.string(),
    uf: z.string(),
  })
  .transform(({ empresa_id, ...resto }) => ({ ...resto, empresaId: empresa_id }));
export type FilialCadastro = z.output<typeof filialSchema>;

const precoSchema = z
  .object({
    produto: z.enum(PRODUTOS_POSTO),
    preco: z.number(),
    atualizado_em: z.coerce.date(),
    origem: z.enum(ORIGENS_PRECO),
  })
  .transform(({ atualizado_em, ...resto }) => ({ ...resto, atualizadoEm: atualizado_em }));
export type PrecoCadastro = z.output<typeof precoSchema>;

const postoSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    endereco: z.string().nullable(),
    cidade: z.string().nullable(),
    distancia_km: z.number().nullable(),
    selo: z.enum(SELOS_POSTO).nullable(),
    precos: z.array(precoSchema),
    simulado: z.boolean(),
  })
  .transform(({ distancia_km, ...resto }) => ({ ...resto, distanciaKm: distancia_km }));
export type PostoCadastro = z.output<typeof postoSchema>;

/** Corpo do PATCH /filiais/:id (snake_case). */
export interface CorrecaoFilial {
  empresa_id: string;
  nome: string;
  cidade: string;
}

/** Corpo do PATCH /postos/:id (snake_case; preço em R$ por litro). */
export interface CorrecaoPosto {
  nome: string;
  endereco: string | null;
  distancia_km: number | null;
  selo: (typeof SELOS_POSTO)[number] | null;
  precos: Partial<Record<ProdutoPosto, number>>;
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

export class FiliaisPostosApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async empresas(): Promise<EmpresaCadastro[]> {
    return z.array(empresaSchema).parse(await this.chamar('GET', '/empresas'));
  }

  async filiais(): Promise<FilialCadastro[]> {
    return z.array(filialSchema).parse(await this.chamar('GET', '/filiais'));
  }

  async corrigirFilial(id: string, corpo: CorrecaoFilial): Promise<FilialCadastro> {
    return filialSchema.parse(
      await this.chamar('PATCH', `/filiais/${encodeURIComponent(id)}`, corpo),
    );
  }

  async postos(): Promise<PostoCadastro[]> {
    return z.array(postoSchema).parse(await this.chamar('GET', '/postos?limite=500'));
  }

  async corrigirPosto(id: string, corpo: CorrecaoPosto): Promise<PostoCadastro> {
    return postoSchema.parse(
      await this.chamar('PATCH', `/postos/${encodeURIComponent(id)}`, corpo),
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
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return json;
  }
}
