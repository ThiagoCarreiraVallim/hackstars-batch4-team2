// Cliente da API (apps/api) para o app do condutor (/campo). Roda só no servidor do Next: o
// token do Logto não vai ao navegador. Toda resposta passa por zod (R7) e sai em camelCase
// (a API fala snake_case). Mesmo padrão de lib/usuarios (urlDaApi e token do recurso da API).
import type { NIVEIS_COMBUSTIVEL, UTILIZACAO_TIPOS } from '@frota/domain';
import {
  ABASTECIMENTO_STATUS,
  CHAMADO_STATUS,
  CHECKLIST_SEMANA_STATUS,
  COMBUSTIVEIS,
  CONTRATO_TIPOS,
  PRODUTOS_POSTO,
  VINCULOS_PRIME,
} from '@frota/domain';
import { z } from 'zod';
import { getLogtoConfig } from '../logto';
import { sessaoSimuladaAtiva } from '../sessao';
import { ApiError } from '../usuarios/api';
import { urlDaApi } from '../usuarios/cliente';
import { recusaSemanaSchema } from './checklist/semana';

export { ApiError };

const data = z.coerce.date();
const dataOpcional = z.coerce
  .date()
  .nullish()
  .transform((d) => d ?? null);
const textoOpcional = z
  .string()
  .nullish()
  .transform((t) => t ?? null);
const numeroOpcional = z
  .number()
  .nullish()
  .transform((n) => n ?? null);
const simulado = z.boolean().default(false);

export const meSchema = z
  .object({ condutor_id: textoOpcional, filial_id: textoOpcional, nome: textoOpcional })
  .transform((m) => ({ condutorId: m.condutor_id, filialId: m.filial_id, nome: m.nome }));
export type Me = z.output<typeof meSchema>;

export const condutorSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    /** Mascarado pela API (a tela mascara de novo: nunca mostra completo aqui). */
    cpf: textoOpcional,
    cnh: textoOpcional,
    cnh_validade: textoOpcional,
    filial_id: textoOpcional,
    filial: textoOpcional,
    veiculos: z.array(z.object({ id: z.string(), placa: z.string() })).default([]),
    simulado,
  })
  .transform((c) => ({
    id: c.id,
    nome: c.nome,
    cpf: c.cpf,
    cnh: c.cnh,
    cnhValidade: c.cnh_validade,
    filialId: c.filial_id,
    filial: c.filial,
    veiculos: c.veiculos,
    simulado: c.simulado,
  }));
export type CondutorCampo = z.output<typeof condutorSchema>;

export const veiculoSchema = z
  .object({
    id: z.string(),
    placa: z.string(),
    marca: textoOpcional,
    modelo: z.string(),
    ano: numeroOpcional,
    filial_id: textoOpcional,
    condutor_id: textoOpcional,
    situacao: z.string().nullish(),
    km_atual: z.number(),
    combustivel: z
      .enum(COMBUSTIVEIS)
      .nullish()
      .transform((c) => c ?? null),
    capacidade_tanque_l: numeroOpcional,
    contrato: z
      .enum(CONTRATO_TIPOS)
      .nullish()
      .transform((c) => c ?? null),
    prime: z
      .object({
        vinculo: z
          .enum(VINCULOS_PRIME)
          .nullish()
          .transform((v) => v ?? null),
        saldo_contratado: numeroOpcional,
        saldo_restante: numeroOpcional,
        atualizado_em: dataOpcional,
      })
      .nullish()
      .transform((p) => p ?? null),
    simulado,
  })
  .transform((v) => ({
    id: v.id,
    placa: v.placa,
    marca: v.marca,
    modelo: v.modelo,
    ano: v.ano,
    filialId: v.filial_id,
    condutorId: v.condutor_id,
    kmAtual: v.km_atual,
    combustivel: v.combustivel,
    capacidadeTanqueL: v.capacidade_tanque_l,
    contrato: v.contrato,
    prime: v.prime
      ? {
          vinculo: v.prime.vinculo,
          saldoContratado: v.prime.saldo_contratado,
          saldoRestante: v.prime.saldo_restante,
          atualizadoEm: v.prime.atualizado_em,
        }
      : null,
    simulado: v.simulado,
  }));
export type VeiculoCampo = z.output<typeof veiculoSchema>;

/** C2: linha de GET /checklists/semana. */
export const semanaSchema = z
  .object({
    veiculo_id: z.string(),
    placa: z.string(),
    modelo: textoOpcional,
    departamento: textoOpcional,
    usuarios: z.array(z.object({ pessoa_id: z.string(), nome: z.string() })).default([]),
    status: z.enum(CHECKLIST_SEMANA_STATUS),
    prazo: data,
    ultimo_checklist_em: dataOpcional,
    aprovacao_ate: dataOpcional,
    recusa: recusaSemanaSchema,
  })
  .transform((s) => ({
    veiculoId: s.veiculo_id,
    placa: s.placa,
    modelo: s.modelo,
    departamento: s.departamento,
    usuarios: s.usuarios.map((u) => ({ pessoaId: u.pessoa_id, nome: u.nome })),
    status: s.status,
    prazo: s.prazo,
    ultimoChecklistEm: s.ultimo_checklist_em,
    aprovacaoAte: s.aprovacao_ate,
    recusa: s.recusa,
  }));
export type SemanaCampo = z.output<typeof semanaSchema>;

export const checklistSchema = z
  .object({
    id: z.string(),
    realizado_em: data,
    km: numeroOpcional,
    revisao: z.string(),
    prazo_situacao: textoOpcional,
    aprovacao_ate: dataOpcional,
  })
  .transform((c) => ({
    id: c.id,
    realizadoEm: c.realizado_em,
    km: c.km,
    revisao: c.revisao,
    prazoSituacao: c.prazo_situacao,
    aprovacaoAte: c.aprovacao_ate,
  }));
export type ChecklistCampo = z.output<typeof checklistSchema>;

export const abastecimentoSchema = z
  .object({
    id: z.string(),
    veiculo_id: z.string(),
    condutor_id: textoOpcional,
    ocorrido_em: data,
    posto: z.string(),
    cidade: textoOpcional,
    litros: z.number(),
    valor: z.number(),
    preco_litro: numeroOpcional,
    km: numeroOpcional,
    combustivel: z.enum(COMBUSTIVEIS),
    produto_prime: textoOpcional,
    status: z.enum(ABASTECIMENTO_STATUS),
    motivo_recusa: textoOpcional,
    codigo_bloqueio: textoOpcional,
    mensagem_prime: textoOpcional,
    simulado,
  })
  .transform((a) => ({
    id: a.id,
    veiculoId: a.veiculo_id,
    condutorId: a.condutor_id,
    ocorridoEm: a.ocorrido_em,
    posto: a.posto,
    cidade: a.cidade,
    litros: a.litros,
    valor: a.valor,
    precoLitro: a.preco_litro,
    km: a.km,
    combustivel: a.combustivel,
    produtoPrime: a.produto_prime,
    status: a.status,
    motivoRecusa: a.motivo_recusa,
    codigoBloqueio: a.codigo_bloqueio,
    mensagemPrime: a.mensagem_prime,
    simulado: a.simulado,
  }));
export type AbastecimentoCampo = z.output<typeof abastecimentoSchema>;

export const postoSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    endereco: textoOpcional,
    bairro: textoOpcional,
    cidade: textoOpcional,
    uf: textoOpcional,
    latitude: numeroOpcional,
    longitude: numeroOpcional,
    precos: z
      .array(z.object({ produto: z.enum(PRODUTOS_POSTO), preco: z.number(), atualizado_em: data }))
      .default([]),
    simulado,
  })
  .transform((p) => ({
    ...p,
    precos: p.precos.map((x) => ({
      produto: x.produto,
      preco: x.preco,
      atualizadoEm: x.atualizado_em,
    })),
  }));
export type PostoCampo = z.output<typeof postoSchema>;

export const regraSchema = z
  .object({
    hora_inicio: z.string(),
    hora_fim: z.string(),
    intervalo_minimo_min: z.number(),
    max_por_dia: z.number(),
    simulado,
  })
  .transform((r) => ({
    horaInicio: r.hora_inicio,
    horaFim: r.hora_fim,
    intervaloMinimoMin: r.intervalo_minimo_min,
    maxPorDia: r.max_por_dia,
    simulado: r.simulado,
  }));
export type RegraCampo = z.output<typeof regraSchema>;

/** Metadados do CRLV (GET /veiculos/:id/crlv, regra da #49). */
export const crlvSchema = z
  .object({
    documento_id: z.string(),
    /** AAAA-MM-DD */
    vencimento: textoOpcional,
    exercicio: textoOpcional,
    liberado: z.boolean().default(false),
    /** null = documento ainda sem arquivo. */
    sha256: textoOpcional,
  })
  .transform((c) => ({
    documentoId: c.documento_id,
    vencimento: c.vencimento,
    exercicio: c.exercicio,
    liberado: c.liberado,
    sha256: c.sha256,
  }));
export type CrlvCampo = z.output<typeof crlvSchema>;

export const revisaoSchema = z
  .object({
    id: z.string(),
    descricao: z.string(),
    km_previsto: numeroOpcional,
    data_prevista: textoOpcional,
    realizada: z.boolean(),
  })
  .transform((r) => ({
    id: r.id,
    descricao: r.descricao,
    kmPrevisto: r.km_previsto,
    dataPrevista: r.data_prevista,
    realizada: r.realizada,
  }));
export type RevisaoCampo = z.output<typeof revisaoSchema>;

/** Status de hoje (CHAMADO_STATUS) e os do C5 (novo, em_tratamento). */
export const STATUS_CHAMADO_API = [...CHAMADO_STATUS, 'novo', 'em_tratamento'] as const;

export const chamadoSchema = z
  .object({
    id: z.string(),
    protocolo: textoOpcional,
    veiculo_id: textoOpcional,
    aberto_por: z.string(),
    categoria: z.string(),
    status: z.enum(STATUS_CHAMADO_API),
    sla_horas: z.number(),
    /** C5: aberto_em + prazo da categoria. */
    prazo_em: dataOpcional,
    prazo_dias: numeroOpcional,
    responsavel: textoOpcional,
    descricao: z.string(),
    aberto_em: data,
    resolvido_em: dataOpcional,
    tem_foto: z.boolean().default(false),
    evidencias: z.array(z.unknown()).nullish(),
    historico: z
      .array(z.object({ em: data, texto: z.string() }))
      .nullish()
      .transform((h) => h ?? null),
    simulado,
  })
  .transform((c) => ({
    id: c.id,
    protocolo: c.protocolo,
    veiculoId: c.veiculo_id,
    abertoPor: c.aberto_por,
    categoria: c.categoria,
    status: c.status,
    slaHoras: c.sla_horas,
    prazoEm: c.prazo_em,
    prazoDias: c.prazo_dias,
    responsavel: c.responsavel,
    descricao: c.descricao,
    abertoEm: c.aberto_em,
    resolvidoEm: c.resolvido_em,
    evidencias: c.evidencias ? c.evidencias.length : c.tem_foto ? 1 : 0,
    historico: c.historico,
    simulado: c.simulado,
  }));
export type ChamadoCampo = z.output<typeof chamadoSchema>;

export const telefoneSchema = z
  .object({ id: z.string(), telefone: z.string(), principal: z.boolean().default(false) })
  .transform((t) => ({ id: t.id, telefone: t.telefone, principal: t.principal }));
export type TelefoneCampo = z.output<typeof telefoneSchema>;

export const cotaSchema = z
  .object({
    cota_litros_mes: numeroOpcional,
    consumido_litros: z.number(),
    percentual_usado: numeroOpcional,
  })
  .transform((c) => ({
    cotaLitrosMes: c.cota_litros_mes,
    consumidoLitros: c.consumido_litros,
    percentualUsado: c.percentual_usado,
  }));
export type CotaPessoaCampo = z.output<typeof cotaSchema>;

/** GET /posses: período de posse com o nome de quem está com o veículo. */
export const posseSchema = z
  .object({
    id: z.string(),
    veiculo_id: z.string(),
    condutor_id: z.string(),
    condutor_nome: z.string(),
    inicio: data,
    km_inicio: numeroOpcional,
  })
  .transform((p) => ({
    id: p.id,
    veiculoId: p.veiculo_id,
    condutorId: p.condutor_id,
    condutorNome: p.condutor_nome,
    inicio: p.inicio,
    kmInicio: p.km_inicio,
  }));
export type PosseCampo = z.output<typeof posseSchema>;

export const SITUACOES_CNH_CAMPO = ['valida', 'vence_30d', 'vencida', 'sem_dado'] as const;

/** GET /veiculos/:id/condutores: quem pode receber o veículo numa passagem. */
export const condutorVeiculoSchema = z
  .object({
    pessoa_id: z.string(),
    nome: z.string(),
    principal: z.boolean(),
    cnh_validade: textoOpcional,
    cnh_situacao: z.enum(SITUACOES_CNH_CAMPO),
  })
  .transform((c) => ({
    pessoaId: c.pessoa_id,
    nome: c.nome,
    principal: c.principal,
    cnhValidade: c.cnh_validade,
    cnhSituacao: c.cnh_situacao,
  }));
export type CondutorVeiculoCampo = z.output<typeof condutorVeiculoSchema>;

/** Corpo do POST /utilizacoes (snake_case). */
export interface NovaUtilizacaoCampo {
  veiculo_id: string;
  condutor_id: string;
  tipo: (typeof UTILIZACAO_TIPOS)[number];
  km: number;
  combustivel: (typeof NIVEIS_COMBUSTIVEL)[number];
  itinerario?: string;
  finalidade?: string;
  declaracao_devolucao?: boolean;
  origem: 'web';
}

type Query = Record<string, string | number | undefined>;

function montarQuery(q: Query = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') p.set(k, String(v));
  const t = p.toString();
  return t ? `?${t}` : '';
}

function mensagemDeErro(corpo: unknown): string | undefined {
  const { message } = (corpo ?? {}) as { message?: string | string[] };
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : undefined;
}

const id = (v: string) => encodeURIComponent(v);

export class CampoApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async me(): Promise<Me> {
    return meSchema.parse(await this.chamar('GET', '/me'));
  }

  async condutor(condutorId: string): Promise<CondutorCampo> {
    return condutorSchema.parse(await this.chamar('GET', `/condutores/${id(condutorId)}`));
  }

  async veiculosDoCondutor(condutorId: string): Promise<VeiculoCampo[]> {
    const q = montarQuery({ condutor_id: condutorId });
    return z.array(veiculoSchema).parse(await this.chamar('GET', `/veiculos${q}`));
  }

  async veiculo(veiculoId: string): Promise<VeiculoCampo> {
    return veiculoSchema.parse(await this.chamar('GET', `/veiculos/${id(veiculoId)}`));
  }

  /** C2. null = a rota não existe (404). */
  async semana(veiculoId: string): Promise<SemanaCampo[] | null> {
    const r = await this.talvez(
      'GET',
      `/checklists/semana${montarQuery({ veiculo_id: veiculoId })}`,
    );
    return r === null ? null : z.array(semanaSchema).parse(r);
  }

  async checklists(veiculoId: string, limite: number): Promise<ChecklistCampo[]> {
    const q = montarQuery({ veiculo_id: veiculoId, limite });
    return z.array(checklistSchema).parse(await this.chamar('GET', `/checklists${q}`));
  }

  async abastecimentos(filtros: {
    veiculo_id?: string;
    condutor_id?: string;
    status?: 'aprovado' | 'recusado';
    desde?: string;
    ate?: string;
    limite?: number;
    offset?: number;
  }): Promise<AbastecimentoCampo[]> {
    return z
      .array(abastecimentoSchema)
      .parse(await this.chamar('GET', `/abastecimentos${montarQuery(filtros)}`));
  }

  async postos(filtros: {
    cidade?: string;
    produto?: (typeof PRODUTOS_POSTO)[number];
    limite?: number;
  }): Promise<PostoCampo[]> {
    return z.array(postoSchema).parse(await this.chamar('GET', `/postos${montarQuery(filtros)}`));
  }

  /** null = sem regra (404). */
  async regraVigente(veiculoId: string): Promise<RegraCampo | null> {
    const q = montarQuery({ veiculo_id: veiculoId });
    const r = await this.talvez('GET', `/regras-abastecimento/vigente${q}`);
    return r === null ? null : regraSchema.parse(r);
  }

  /** null = sem CRLV visível para a sessão (404: não vinculado, não liberado ou sem documento). */
  async crlv(veiculoId: string): Promise<CrlvCampo | null> {
    const r = await this.talvez('GET', `/veiculos/${id(veiculoId)}/crlv`);
    return r === null ? null : crlvSchema.parse(r);
  }

  async revisoes(veiculoId: string): Promise<RevisaoCampo[]> {
    return z
      .array(revisaoSchema)
      .parse(await this.chamar('GET', `/veiculos/${id(veiculoId)}/revisoes`));
  }

  async chamados(abertoPor: string): Promise<ChamadoCampo[]> {
    const q = montarQuery({ aberto_por: abertoPor });
    return z.array(chamadoSchema).parse(await this.chamar('GET', `/chamados${q}`));
  }

  async criarChamado(corpo: unknown, chave: string): Promise<ChamadoCampo> {
    return chamadoSchema.parse(
      await this.chamar('POST', '/chamados', corpo, { 'idempotency-key': chave }),
    );
  }

  async telefones(pessoaId: string): Promise<TelefoneCampo[]> {
    return z
      .array(telefoneSchema)
      .parse(await this.chamar('GET', `/pessoas/${id(pessoaId)}/telefones`));
  }

  /** null = a rota não existe (404). */
  async cotaPessoa(pessoaId: string): Promise<CotaPessoaCampo | null> {
    const r = await this.talvez('GET', `/pessoas/${id(pessoaId)}/cota-combustivel`);
    return r === null ? null : cotaSchema.parse(r);
  }

  /** Período de posse aberto do veículo (com quem ele está agora); null = nenhum. */
  async posseAberta(veiculoId: string): Promise<PosseCampo | null> {
    const q = montarQuery({ veiculo_id: veiculoId, abertas: 'true', limite: 1 });
    const [posse] = z.array(posseSchema).parse(await this.chamar('GET', `/posses${q}`));
    return posse ?? null;
  }

  /** Condutores vinculados ao veículo (sem CPF nem número da CNH). */
  async condutoresDoVeiculo(veiculoId: string): Promise<CondutorVeiculoCampo[]> {
    return z
      .array(condutorVeiculoSchema)
      .parse(await this.chamar('GET', `/veiculos/${id(veiculoId)}/condutores`));
  }

  /** "Peguei" (saida) ou "devolvi" (retorno). `chave` = Idempotency-Key (duplo toque). */
  async registrarUtilizacao(corpo: NovaUtilizacaoCampo, chave: string): Promise<void> {
    await this.chamar('POST', '/utilizacoes', corpo, { 'idempotency-key': chave });
  }

  /** Passa o veículo a outro condutor (encerra a posse de quem entrega). */
  async passarVeiculo(corpo: { veiculo_id: string; para_condutor_id: string; km: number }) {
    await this.chamar('POST', '/posses/passagem', corpo);
  }

  private async talvez(metodo: string, caminho: string): Promise<unknown> {
    try {
      return await this.chamar(metodo, caminho);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  private async chamar(
    metodo: string,
    caminho: string,
    corpo?: unknown,
    extras: Record<string, string> = {},
  ): Promise<unknown> {
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
          ...extras,
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch {
      throw new ApiError(502, 'Não foi possível falar com o servidor. Tente de novo.');
    }
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    return json;
  }
}

type Env = Record<string, string | undefined>;

export function criarCampoApi(
  obterToken: () => Promise<string | undefined>,
  env: Env = process.env,
  http?: typeof fetch,
): CampoApi {
  return new CampoApi(urlDaApi(env), obterToken, http);
}

/** `acao` = Server Action / Route Handler; `pagina` = Server Component. */
export function obterCampoApi(contexto: 'pagina' | 'acao'): CampoApi {
  return criarCampoApi(async () => {
    if (sessaoSimuladaAtiva()) return undefined;
    const config = getLogtoConfig();
    const recurso = process.env.LOGTO_API_RESOURCE;
    if (!recurso) throw new Error('Defina LOGTO_API_RESOURCE em apps/web/.env.local');
    const logto = await import('@logto/next/server-actions');
    return contexto === 'acao'
      ? logto.getAccessToken(config, recurso)
      : logto.getAccessTokenRSC(config, recurso);
  });
}
