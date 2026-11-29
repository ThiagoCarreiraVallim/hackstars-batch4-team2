// Cliente da API de importações (F02, issue #51). Roda só no servidor: o token do Logto não
// vai ao navegador. Toda resposta passa por zod antes de ser usada (R7); a API fala snake_case
// (ADR 0005) e o mapeamento para camelCase fica aqui.
import { IMPORTACAO_FONTES, IMPORTACAO_SITUACOES } from '@frota/domain';
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

/** Fontes que a tela envia como arquivo (as outras chegam por integração, ex. Prime). */
export const FONTES_PLANILHA = [
  'planilha_frota',
  'planilha_orcamento',
  'planilha_pessoas',
  'planilha_unidades',
] as const;
export type FontePlanilha = (typeof FONTES_PLANILHA)[number];
export type FonteImportacao = (typeof IMPORTACAO_FONTES)[number];

export const VALORES_PLANILHA = ['previsto', 'realizado'] as const;
export type ValoresPlanilha = (typeof VALORES_PLANILHA)[number];

export const importacaoSchema = z
  .object({
    id: z.string(),
    fonte: z.enum(IMPORTACAO_FONTES),
    situacao: z.enum(IMPORTACAO_SITUACOES),
    arquivo_nome: z.string(),
    sha256: z.string(),
    competencia: z.string().nullable(),
    linhas_total: z.number().int(),
    linhas_validas: z.number().int(),
    linhas_erro: z.number().int(),
    linhas_duplicadas: z.number().int(),
    erros: z.array(z.object({ linha: z.number(), mensagem: z.string() })),
    enviado_por: z.string(),
    criado_em: z.string(),
  })
  .transform((i) => ({
    id: i.id,
    fonte: i.fonte,
    situacao: i.situacao,
    arquivoNome: i.arquivo_nome,
    sha256: i.sha256,
    competencia: i.competencia,
    linhasTotal: i.linhas_total,
    linhasValidas: i.linhas_validas,
    linhasErro: i.linhas_erro,
    linhasDuplicadas: i.linhas_duplicadas,
    erros: i.erros,
    enviadoPor: i.enviado_por,
    criadoEm: i.criado_em,
  }));
export type Importacao = z.output<typeof importacaoSchema>;

const base = { aba: z.string(), linha: z.number().int() };

const linhaFrotaSchema = z
  .object({
    ...base,
    empresa: z.string(),
    placa: z.string(),
    filial_texto: z.string(),
    cidade: z.string(),
    departamento: z.string().nullable(),
    sinistrado: z.boolean(),
    condutor: z
      .object({
        nome: z.string(),
        /** A API já devolve mascarada ('*******1234'). */
        cnh: z.string().nullable(),
        cnh_validade: z.string().nullable(),
      })
      .nullable(),
    contrato: z.string(),
    uso: z.string(),
    tipo: z.string().nullable(),
    marca: z.string().nullable(),
    modelo: z.string().nullable(),
    ano: z.number().nullable(),
  })
  .transform(({ filial_texto, condutor, ...resto }) => ({
    ...resto,
    filialTexto: filial_texto,
    condutor: condutor && {
      nome: condutor.nome,
      cnh: condutor.cnh,
      cnhValidade: condutor.cnh_validade,
    },
  }));
export type LinhaFrota = z.output<typeof linhaFrotaSchema>;

const linhaOrcamentoSchema = z
  .object({
    ...base,
    competencia: z.string(),
    area: z.string(),
    area_nome: z.string(),
    categoria: z.string(),
    origem: z.string(),
    previsto: z.number().nullable(),
    realizado: z.number().nullable(),
  })
  .transform(({ area_nome, ...resto }) => ({ ...resto, areaNome: area_nome }));
export type LinhaOrcamento = z.output<typeof linhaOrcamentoSchema>;

/** Já pseudonimizada pela API: nome fictício, telefone e CNH mascarados, sem a chave. */
const linhaPessoaSchema = z
  .object({
    ...base,
    nome: z.string(),
    telefone: z.string().nullable(),
    cnh: z.string(),
    cnh_categoria: z.string().nullable(),
    cnh_validade: z.string().nullable(),
    unidade: z.string(),
    unidade_codigo: z.string(),
    setor: z.string().nullable(),
    departamento: z.string().nullable(),
    cargo: z.string().nullable(),
    ativo: z.boolean(),
  })
  .transform(({ cnh_categoria, cnh_validade, unidade_codigo, ...resto }) => ({
    ...resto,
    cnhCategoria: cnh_categoria,
    cnhValidade: cnh_validade,
    unidadeCodigo: unidade_codigo,
  }));
export type LinhaPessoa = z.output<typeof linhaPessoaSchema>;

const linhaUnidadeSchema = z.object({
  ...base,
  unidade: z.string(),
  codigo: z.string(),
  cidade: z.string(),
  uf: z.string(),
});
export type LinhaUnidade = z.output<typeof linhaUnidadeSchema>;

export type Previa =
  | { fonte: 'planilha_frota'; linhas: LinhaFrota[] }
  | { fonte: 'planilha_orcamento'; linhas: LinhaOrcamento[] }
  | { fonte: 'planilha_pessoas'; linhas: LinhaPessoa[] }
  | { fonte: 'planilha_unidades'; linhas: LinhaUnidade[] };

const LINHA_POR_FONTE = {
  planilha_frota: linhaFrotaSchema,
  planilha_orcamento: linhaOrcamentoSchema,
  planilha_pessoas: linhaPessoaSchema,
  planilha_unidades: linhaUnidadeSchema,
} as const;

export const erroPlanilhaSchema = z.object({
  aba: z.string(),
  linha: z.number().int(),
  mensagens: z.array(z.string()),
});
export type ErroPlanilha = z.output<typeof erroPlanilhaSchema>;

const aplicacaoSchema = z.object({
  criados: z.number().int(),
  atualizados: z.number().int(),
  avisos: z.array(z.string()),
});
export type Aplicacao = z.output<typeof aplicacaoSchema>;

function envioSchema<F extends FontePlanilha>(fonte: F) {
  return z
    .object({
      importacao: importacaoSchema,
      previa: z.array(LINHA_POR_FONTE[fonte]),
      erros: z.array(erroPlanilhaSchema),
      avisos: z.array(z.string()).default([]),
      aplicada: z.boolean(),
      aplicacao: aplicacaoSchema.nullable(),
    })
    .transform(({ previa, ...resto }) => ({
      ...resto,
      previa: { fonte, linhas: previa } as Previa,
    }));
}
export interface ResultadoEnvio {
  importacao: Importacao;
  previa: Previa;
  erros: ErroPlanilha[];
  avisos: string[];
  aplicada: boolean;
  aplicacao: Aplicacao | null;
}

export const empresaSchema = z.object({
  id: z.string(),
  codigo: z.string(),
  nome: z.string(),
  filiais: z.number().int(),
  veiculos: z.number().int(),
  simulado: z.boolean(),
});
export type Empresa = z.output<typeof empresaSchema>;

export const filialSchema = z
  .object({
    id: z.string(),
    empresa_id: z.string().nullable(),
    nome: z.string(),
    cidade: z.string(),
    uf: z.string(),
    unidade_prime: z.string().nullable().optional(),
  })
  .transform(({ empresa_id, unidade_prime, ...resto }) => ({
    ...resto,
    empresaId: empresa_id,
    unidadePrime: unidade_prime ?? null,
  }));
export type Filial = z.output<typeof filialSchema>;

export interface ArquivoModelo {
  nomeArquivo: string;
  tipo: string;
  conteudo: Uint8Array;
}

/** Nome do arquivo no `Content-Disposition` (filename* tem prioridade). */
export function nomeDoArquivo(disposicao: string | null, padrao: string): string {
  if (!disposicao) return padrao;
  const estendido = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(disposicao);
  if (estendido?.[1]) {
    try {
      return decodeURIComponent(estendido[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // cai no filename simples
    }
  }
  const simples = /filename="?([^";]+)"?/i.exec(disposicao);
  return simples?.[1]?.trim() || padrao;
}

/** Erro do NestJS: `{ message }` (texto ou lista) e, na validação, `erros: [{ campo, mensagem }]`. */
function mensagemDeErro(corpo: unknown): string | undefined {
  const { message, erros } = (corpo ?? {}) as {
    message?: string | string[];
    erros?: { campo?: string; mensagem: string }[];
  };
  if (Array.isArray(erros) && erros.length > 0) {
    return erros.map((e) => (e.campo ? `${e.campo}: ${e.mensagem}` : e.mensagem)).join('; ');
  }
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : undefined;
}

export class ImportacaoApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  /** POST /importacoes (multipart). O `form` já vem validado pela Server Action. */
  async enviar(form: FormData): Promise<ResultadoEnvio> {
    const fonte = z.enum(FONTES_PLANILHA).parse(form.get('fonte'));
    const json = await this.json(await this.requisitar('POST', '/importacoes', form));
    return envioSchema(fonte).parse(json);
  }

  async listar(opts: { fonte?: FonteImportacao; limite?: number } = {}): Promise<Importacao[]> {
    const q = new URLSearchParams();
    if (opts.fonte) q.set('fonte', opts.fonte);
    if (opts.limite) q.set('limite', String(opts.limite));
    const texto = q.toString();
    const res = await this.requisitar('GET', `/importacoes${texto ? `?${texto}` : ''}`);
    return z.array(importacaoSchema).parse(await this.json(res));
  }

  async empresas(): Promise<Empresa[]> {
    return z.array(empresaSchema).parse(await this.json(await this.requisitar('GET', '/empresas')));
  }

  async filiais(): Promise<Filial[]> {
    return z.array(filialSchema).parse(await this.json(await this.requisitar('GET', '/filiais')));
  }

  async atualizarFilial(id: string, dados: { cidade: string; uf: string }): Promise<Filial> {
    const res = await this.requisitar('PATCH', `/filiais/${encodeURIComponent(id)}`, dados);
    return filialSchema.parse(await this.json(res));
  }

  /** GET /importacoes/modelos/:fonte: o arquivo sintético para "Baixar modelo". */
  async modelo(fonte: FontePlanilha): Promise<ArquivoModelo> {
    const res = await this.requisitar('GET', `/importacoes/modelos/${encodeURIComponent(fonte)}`);
    if (!res.ok) await this.json(res);
    return {
      nomeArquivo: nomeDoArquivo(res.headers.get('content-disposition'), `modelo-${fonte}`),
      tipo: res.headers.get('content-type') ?? 'application/octet-stream',
      conteudo: new Uint8Array(await res.arrayBuffer()),
    };
  }

  private async requisitar(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
    const token = await this.obterToken();
    const multipart = corpo instanceof FormData;
    try {
      return await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          // multipart: o fetch põe o content-type com o boundary
          ...(corpo === undefined || multipart ? {} : { 'content-type': 'application/json' }),
        },
        body: corpo === undefined ? undefined : multipart ? corpo : JSON.stringify(corpo),
      });
    } catch {
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
  }

  /** Corpo JSON da resposta; erro HTTP vira ApiError com a mensagem da API. */
  private async json(res: Response): Promise<unknown> {
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    return json;
  }
}
