// Cliente da API de configurações (F14): regras de abastecimento, capacidade do tanque por
// veículo e modelo de checklist versionado. Só no servidor: o token do Logto não vai ao
// navegador. Respostas validadas com zod (R7); a API fala snake_case e aqui vira camelCase.
import { TIPOS_PERGUNTA_CHECKLIST } from '@frota/domain';
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

/** Erro da API com as mensagens de validação (400 `mensagens`) quando houver. */
export class ConfiguracoesApiError extends ApiError {
  constructor(
    status: number,
    message: string,
    readonly mensagens: string[] = [],
  ) {
    super(status, message);
    this.name = 'ConfiguracoesApiError';
  }
}

const data = z.string().transform((v) => new Date(v));
const faixa = z.object({ min: z.number(), max: z.number() });

export const regraSchema = z
  .object({
    id: z.string(),
    escopo: z.enum(['geral', 'filial', 'veiculo']),
    filial_id: z.string().nullable(),
    veiculo_id: z.string().nullable(),
    hora_inicio: z.string(),
    hora_fim: z.string(),
    fuso_horario: z.string(),
    intervalo_minimo_min: z.number().int(),
    max_por_dia: z.number().int(),
    faixas_km_l: z.object({
      gasolina: faixa.optional(),
      etanol: faixa.optional(),
      diesel: faixa.optional(),
    }),
    ativo: z.boolean(),
    versao: z.number().int(),
    atualizado_por: z.string().nullable(),
    atualizado_por_nome: z.string().nullable().optional(),
    atualizado_em: data,
  })
  .transform((r) => ({
    id: r.id,
    escopo: r.escopo,
    filialId: r.filial_id,
    veiculoId: r.veiculo_id,
    horaInicio: r.hora_inicio,
    horaFim: r.hora_fim,
    fusoHorario: r.fuso_horario,
    intervaloMinimoMin: r.intervalo_minimo_min,
    maxPorDia: r.max_por_dia,
    faixasKmL: r.faixas_km_l,
    ativo: r.ativo,
    versao: r.versao,
    atualizadoPor: r.atualizado_por,
    atualizadoPorNome: r.atualizado_por_nome ?? null,
    atualizadoEm: r.atualizado_em,
  }));
export type Regra = z.output<typeof regraSchema>;

export const tanqueVeiculoSchema = z
  .object({
    veiculo_id: z.string(),
    placa: z.string(),
    marca: z.string(),
    modelo: z.string(),
    capacidade_veiculo_l: z.number().nullable(),
    capacidade_modelo_l: z.number().nullable(),
    capacidade_efetiva_l: z.number().nullable(),
  })
  .transform((t) => ({
    veiculoId: t.veiculo_id,
    placa: t.placa,
    marca: t.marca,
    modelo: t.modelo,
    capacidadeVeiculoL: t.capacidade_veiculo_l,
    capacidadeModeloL: t.capacidade_modelo_l,
    capacidadeEfetivaL: t.capacidade_efetiva_l,
  }));
export type TanqueVeiculo = z.output<typeof tanqueVeiculoSchema>;

const listaTanquesSchema = z.object({ itens: z.array(tanqueVeiculoSchema), total: z.number() });
export type ListaTanques = z.output<typeof listaTanquesSchema>;

export const fotoModeloSchema = z.object({
  id: z.string(),
  posicao: z.string(),
  rotulo: z.string(),
  instrucao: z.string(),
  obrigatoria: z.boolean(),
  ativo: z.boolean(),
  ordem: z.number(),
  travada: z.boolean(),
});
export type FotoModelo = z.output<typeof fotoModeloSchema>;

export const perguntaModeloSchema = z
  .object({
    id: z.string(),
    codigo: z.string(),
    bloco: z.string(),
    rotulo: z.string(),
    tipo: z.enum(TIPOS_PERGUNTA_CHECKLIST),
    ativo: z.boolean(),
    abre_chamado: z.boolean(),
    resposta_problema: z.enum(['sim', 'nao']).nullable(),
    categoria_chamado: z.string().nullable(),
    ordem: z.number(),
  })
  .transform((p) => ({
    id: p.id,
    codigo: p.codigo,
    bloco: p.bloco,
    rotulo: p.rotulo,
    tipo: p.tipo,
    ativo: p.ativo,
    abreChamado: p.abre_chamado,
    respostaProblema: p.resposta_problema,
    categoriaChamado: p.categoria_chamado,
    ordem: p.ordem,
  }));
export type PerguntaModelo = z.output<typeof perguntaModeloSchema>;

export const modeloChecklistSchema = z
  .object({
    id: z.string(),
    codigo: z.string(),
    nome: z.string(),
    versao: z.number().int(),
    atualizado_em: data,
    atualizado_por: z.string().nullable(),
    atualizado_por_nome: z.string().nullable(),
    fotos: z.array(fotoModeloSchema),
    perguntas: z.array(perguntaModeloSchema),
  })
  .transform((m) => ({
    id: m.id,
    codigo: m.codigo,
    nome: m.nome,
    versao: m.versao,
    atualizadoEm: m.atualizado_em,
    atualizadoPor: m.atualizado_por,
    atualizadoPorNome: m.atualizado_por_nome,
    fotos: m.fotos,
    perguntas: m.perguntas,
  }));
export type ModeloChecklist = z.output<typeof modeloChecklistSchema>;

export const versaoChecklistSchema = z
  .object({
    id: z.string(),
    versao: z.number().int(),
    ativo: z.boolean(),
    atualizado_em: data,
    atualizado_por: z.string().nullable(),
    atualizado_por_nome: z.string().nullable(),
    resumo: z.array(z.string()),
  })
  .transform((v) => ({
    id: v.id,
    versao: v.versao,
    ativo: v.ativo,
    atualizadoEm: v.atualizado_em,
    atualizadoPor: v.atualizado_por,
    atualizadoPorNome: v.atualizado_por_nome,
    resumo: v.resumo,
  }));
export type VersaoChecklist = z.output<typeof versaoChecklistSchema>;

/** Corpo do PATCH /regras-abastecimento/:id (snake_case). */
export interface CorpoRegra {
  hora_inicio: string;
  hora_fim: string;
  intervalo_minimo_min: number;
  max_por_dia: number;
  faixas_km_l: Partial<Record<'gasolina' | 'etanol' | 'diesel', { min: number; max: number }>>;
}

/** Corpo do POST /checklist-modelos/:id/versoes (só o que mudou). */
export interface CorpoNovaVersao {
  versao_base: number;
  fotos: { id: string; ativo: boolean }[];
  perguntas: {
    id: string | null;
    rotulo: string;
    ativo: boolean;
    abre_chamado: boolean;
    resposta_problema: 'sim' | 'nao' | null;
    categoria_chamado: string | null;
  }[];
}

function erroDaApi(corpo: unknown, status: number): ConfiguracoesApiError {
  const { message, mensagens, erros } = (corpo ?? {}) as {
    message?: string | string[];
    mensagens?: unknown;
    erros?: { campo: string; mensagem: string }[];
  };
  const lista = Array.isArray(mensagens)
    ? mensagens.filter((m): m is string => typeof m === 'string')
    : Array.isArray(erros)
      ? erros.map((e) => `${e.campo}: ${e.mensagem}`)
      : [];
  const texto = Array.isArray(message) ? message.join('; ') : message;
  return new ConfiguracoesApiError(
    status,
    (lista.length ? lista.join(' ') : texto) || `Falha na API (${status})`,
    lista,
  );
}

export class ConfiguracoesApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  /** Regras ativas (geral, por filial e por veículo). */
  async regras(): Promise<Regra[]> {
    return z.array(regraSchema).parse(await this.chamar('GET', '/regras-abastecimento?ativo=true'));
  }

  async atualizarRegra(id: string, corpo: CorpoRegra): Promise<Regra> {
    return regraSchema.parse(
      await this.chamar('PATCH', `/regras-abastecimento/${encodeURIComponent(id)}`, corpo),
    );
  }

  async tanquesVeiculos(f: { busca?: string; pagina: number; porPagina: number }) {
    const q = new URLSearchParams({ pagina: String(f.pagina), por_pagina: String(f.porPagina) });
    if (f.busca) q.set('busca', f.busca);
    return listaTanquesSchema.parse(
      await this.chamar('GET', `/regras-abastecimento/tanques-veiculos?${q}`),
    );
  }

  async definirTanqueVeiculo(veiculoId: string, capacidadeL: number | null) {
    return tanqueVeiculoSchema.parse(
      await this.chamar(
        'PUT',
        `/regras-abastecimento/tanques-veiculos/${encodeURIComponent(veiculoId)}`,
        { capacidade_tanque_l: capacidadeL },
      ),
    );
  }

  /** null = ainda não há modelo de checklist ativo (404). */
  async modeloChecklist(): Promise<ModeloChecklist | null> {
    try {
      return modeloChecklistSchema.parse(
        await this.chamar('GET', '/checklist-modelos/configuracao'),
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }

  async versoesChecklist(codigo: string): Promise<VersaoChecklist[]> {
    return z
      .array(versaoChecklistSchema)
      .parse(await this.chamar('GET', `/checklist-modelos/${encodeURIComponent(codigo)}/versoes`));
  }

  async novaVersaoChecklist(id: string, corpo: CorpoNovaVersao): Promise<ModeloChecklist> {
    return modeloChecklistSchema.parse(
      await this.chamar('POST', `/checklist-modelos/${encodeURIComponent(id)}/versoes`, corpo),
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
      throw new ConfiguracoesApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) throw erroDaApi(json, res.status);
    return json;
  }
}
