// Cliente da API do /cadastro (#44). Só no servidor (o token do Logto não vai ao navegador).
// Respostas validadas com zod (R7) e convertidas para camelCase.
import { ROLES } from '@frota/auth';
import { COMBUSTIVEIS, CONTRATO_TIPOS, VEICULO_SITUACOES, VEICULO_TIPOS } from '@frota/domain';
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

const resumoSchema = z
  .object({
    condutores_total: z.number(),
    ativos: z.number(),
    inativos: z.number(),
    ativos_sem_celular: z.number(),
    ativos_sem_celular_pct: z.number(),
    ativos_cnh_vencida: z.number(),
    unidades: z.number(),
    atualizado_em: z.string().nullable(),
  })
  .transform((r) => ({
    condutoresTotal: r.condutores_total,
    ativos: r.ativos,
    inativos: r.inativos,
    ativosSemCelular: r.ativos_sem_celular,
    ativosSemCelularPct: r.ativos_sem_celular_pct,
    ativosCnhVencida: r.ativos_cnh_vencida,
    unidades: r.unidades,
    atualizadoEm: r.atualizado_em,
  }));
export type ResumoBase = z.output<typeof resumoSchema>;

const pessoaSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    cargo: z.string().nullable(),
    papel: z.enum(ROLES),
    nivel: z.string(),
    filial_id: z.string(),
    filial: z.string(),
    setor_id: z.string().nullable(),
    setor: z.string().nullable(),
    celulares: z.array(z.string()),
    cnh_validade: z.string().nullable(),
    cnh_vencida: z.boolean(),
    sem_celular: z.boolean(),
    situacao: z.enum(['ativo', 'inativo']),
    tem_acesso: z.boolean(),
    aviso: z.string().optional(),
  })
  .transform((p) => ({
    id: p.id,
    nome: p.nome,
    cargo: p.cargo,
    papel: p.papel,
    nivel: p.nivel,
    filialId: p.filial_id,
    filial: p.filial,
    setorId: p.setor_id,
    setor: p.setor,
    celulares: p.celulares,
    cnhValidade: p.cnh_validade,
    cnhVencida: p.cnh_vencida,
    semCelular: p.sem_celular,
    situacao: p.situacao,
    temAcesso: p.tem_acesso,
    aviso: p.aviso,
  }));
export type PessoaCadastro = z.output<typeof pessoaSchema>;

const listaPessoasSchema = z
  .object({
    itens: z.array(pessoaSchema),
    total: z.number(),
    pagina: z.number(),
    por_pagina: z.number(),
    pendencias: z.object({
      sem_celular: z.number(),
      cnh_vencida: z.number(),
      com_pendencia: z.number(),
    }),
  })
  .transform((l) => ({
    itens: l.itens,
    total: l.total,
    pagina: l.pagina,
    porPagina: l.por_pagina,
    pendencias: {
      semCelular: l.pendencias.sem_celular,
      cnhVencida: l.pendencias.cnh_vencida,
      comPendencia: l.pendencias.com_pendencia,
    },
  }));
export type ListaPessoas = z.output<typeof listaPessoasSchema>;

const veiculoSchema = z
  .object({
    id: z.string(),
    placa: z.string(),
    marca: z.string(),
    modelo: z.string(),
    tipo: z.enum(VEICULO_TIPOS).nullable(),
    combustivel: z.enum(COMBUSTIVEIS).nullable(),
    capacidade_tanque_l: z.number().nullable(),
    filial_id: z.string(),
    filial: z.string(),
    setor_id: z.string().nullable(),
    setor: z.string().nullable(),
    frota: z.enum(['propria', 'locada']),
    contrato: z.enum(CONTRATO_TIPOS).nullable(),
    km_atual: z.number(),
    condutor_id: z.string().nullable(),
    condutor: z.string().nullable(),
    cota_litros_mes: z.number().nullable(),
    crlv_disponivel: z.boolean(),
    crlv_validade: z.string().nullable(),
    situacao: z.enum(VEICULO_SITUACOES),
  })
  .transform((v) => ({
    id: v.id,
    placa: v.placa,
    marca: v.marca,
    modelo: v.modelo,
    tipo: v.tipo,
    combustivel: v.combustivel,
    capacidadeTanqueL: v.capacidade_tanque_l,
    filialId: v.filial_id,
    filial: v.filial,
    setorId: v.setor_id,
    setor: v.setor,
    frota: v.frota,
    contrato: v.contrato,
    kmAtual: v.km_atual,
    condutorId: v.condutor_id,
    condutor: v.condutor,
    cotaLitrosMes: v.cota_litros_mes,
    crlvDisponivel: v.crlv_disponivel,
    crlvValidade: v.crlv_validade,
    situacao: v.situacao,
  }));
export type VeiculoCadastro = z.output<typeof veiculoSchema>;

const listaVeiculosSchema = z
  .object({
    itens: z.array(veiculoSchema),
    total: z.number(),
    pagina: z.number(),
    por_pagina: z.number(),
  })
  .transform((l) => ({
    itens: l.itens,
    total: l.total,
    pagina: l.pagina,
    porPagina: l.por_pagina,
  }));
export type ListaVeiculos = z.output<typeof listaVeiculosSchema>;

const pessoaCriadaSchema = z
  .object({
    pessoa_id: z.string(),
    nome: z.string(),
    senha_temporaria: z.string().nullable(),
    telefones: z.array(z.string()),
    aviso: z.string().optional(),
  })
  .transform((r) => ({
    pessoaId: r.pessoa_id,
    nome: r.nome,
    senhaTemporaria: r.senha_temporaria,
    telefones: r.telefones,
    aviso: r.aviso,
  }));
export type PessoaCriada = z.output<typeof pessoaCriadaSchema>;

const registroSchema = z.array(
  z
    .object({ ocorrido_em: z.string(), texto: z.string() })
    .transform((e) => ({ ocorridoEm: e.ocorrido_em, texto: e.texto })),
);
export type EventoRegistro = z.output<typeof registroSchema>[number];

const opcaoSchema = z.object({ id: z.string(), nome: z.string() });
export type Opcao = z.output<typeof opcaoSchema>;
const setorSchema = z
  .object({ id: z.string(), nome: z.string(), filial_id: z.string().nullable() })
  .transform((s) => ({ id: s.id, nome: s.nome, filialId: s.filial_id }));
export type OpcaoSetor = z.output<typeof setorSchema>;
const veiculoOpcaoSchema = z
  .object({ id: z.string(), placa: z.string(), filial_id: z.string() })
  .transform((v) => ({ id: v.id, placa: v.placa, filialId: v.filial_id }));
export type OpcaoVeiculo = z.output<typeof veiculoOpcaoSchema>;
const condutorOpcaoSchema = z
  .object({ id: z.string(), nome: z.string(), filial_id: z.string() })
  .transform((c) => ({ id: c.id, nome: c.nome, filialId: c.filial_id }));
export type OpcaoCondutor = z.output<typeof condutorOpcaoSchema>;

function mensagemDeErro(corpo: unknown): string | undefined {
  const { message, erros } = (corpo ?? {}) as {
    message?: string | string[];
    erros?: { mensagem: string }[];
  };
  if (Array.isArray(erros) && erros.length > 0) return erros.map((e) => e.mensagem).join(' ');
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : undefined;
}

function consulta(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
  const texto = q.toString();
  return texto ? `?${texto}` : '';
}

export class CadastroApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async resumo(): Promise<ResumoBase> {
    return resumoSchema.parse(await this.chamar('GET', '/cadastro/resumo'));
  }

  async pessoas(f: { busca?: string; pendencia?: string; pagina?: number } = {}) {
    return listaPessoasSchema.parse(
      await this.chamar('GET', `/cadastro/pessoas${consulta({ ...f, por_pagina: 25 })}`),
    );
  }

  async criarPessoa(corpo: Record<string, unknown>): Promise<PessoaCriada> {
    return pessoaCriadaSchema.parse(await this.chamar('POST', '/cadastro/pessoas', corpo));
  }

  async corrigirPessoa(id: string, corpo: Record<string, unknown>): Promise<PessoaCadastro> {
    return pessoaSchema.parse(
      await this.chamar('PATCH', `/cadastro/pessoas/${encodeURIComponent(id)}`, corpo),
    );
  }

  async veiculos(f: { busca?: string; pagina?: number } = {}) {
    return listaVeiculosSchema.parse(
      await this.chamar('GET', `/cadastro/veiculos${consulta({ ...f, por_pagina: 25 })}`),
    );
  }

  async criarVeiculo(corpo: Record<string, unknown>): Promise<VeiculoCadastro> {
    return veiculoSchema.parse(await this.chamar('POST', '/cadastro/veiculos', corpo));
  }

  async corrigirVeiculo(id: string, corpo: Record<string, unknown>): Promise<VeiculoCadastro> {
    return veiculoSchema.parse(
      await this.chamar('PATCH', `/cadastro/veiculos/${encodeURIComponent(id)}`, corpo),
    );
  }

  async registro(limite = 8): Promise<EventoRegistro[]> {
    return registroSchema.parse(await this.chamar('GET', `/cadastro/registro?limite=${limite}`));
  }

  async filiais(): Promise<Opcao[]> {
    return z.array(opcaoSchema).parse(await this.chamar('GET', '/filiais'));
  }

  async setores(): Promise<OpcaoSetor[]> {
    return z
      .array(setorSchema)
      .parse(await this.chamar('GET', '/subunidades?tipo=centro_custo&ativo=true'));
  }

  /** C4: departamentos ativos, os setores que o gestor de filial acompanha. */
  async setoresGestor(): Promise<Opcao[]> {
    return z
      .array(z.object({ id: z.string(), nome: z.string(), ativo: z.boolean() }))
      .parse(await this.chamar('GET', '/departamentos'))
      .filter((d) => d.ativo)
      .map(({ id, nome }) => ({ id, nome }));
  }

  async veiculosOpcoes(): Promise<OpcaoVeiculo[]> {
    return z.array(veiculoOpcaoSchema).parse(await this.chamar('GET', '/veiculos?limite=1000'));
  }

  async condutoresOpcoes(): Promise<OpcaoCondutor[]> {
    return z
      .array(condutorOpcaoSchema)
      .parse(await this.chamar('GET', '/condutores?ativo=true&papel=condutor&limite=1000'));
  }

  /** Id do veículo pela placa (a ficha usa a placa na URL). */
  async idPorPlaca(placa: string): Promise<string> {
    const v = z
      .object({ id: z.string() })
      .parse(await this.chamar('GET', `/veiculos/placa/${encodeURIComponent(placa)}`));
    return v.id;
  }

  /** Arquivo do CRLV como veio da API (para o Route Handler repassar). */
  async crlv(veiculoId: string): Promise<Response> {
    const res = await this.requisitar(
      'GET',
      `/veiculos/${encodeURIComponent(veiculoId)}/crlv/arquivo`,
    );
    if (!res.ok) {
      const json: unknown = await res.json().catch(() => ({}));
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return res;
  }

  private async requisitar(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
    const token = await this.obterToken();
    try {
      return await this.http(`${this.baseUrl}${caminho}`, {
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
  }

  private async chamar(metodo: string, caminho: string, corpo?: unknown): Promise<unknown> {
    const res = await this.requisitar(metodo, caminho, corpo);
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return json;
  }
}
