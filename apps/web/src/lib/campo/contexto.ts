// Quem é o condutor do /campo e qual veículo ele está usando. O condutor_id vem SEMPRE da
// sessão (GET /me; na sessão simulada, SESSAO_SIMULADA_CONDUTOR_ID), nunca da URL.
// O veículo atual sai do cookie `frotai_campo_veiculo` (contrato com a issue do checklist,
// que só lê o cookie); cookie inválido ou de veículo que não é da pessoa é ignorado.
import { cache } from 'react';
import { formatarPlaca } from '../formatar';
import { sessaoSimuladaAtiva } from '../sessao';
import { ApiError, obterCampoApi, type CampoApi, type SemanaCampo, type VeiculoCampo } from './api';
import { obterSituacao, travaApp } from './situacao';

export const COOKIE_VEICULO_CAMPO = 'frotai_campo_veiculo';
/** 30 dias. */
export const IDADE_COOKIE_VEICULO_S = 30 * 24 * 60 * 60;

type Env = Record<string, string | undefined>;

export interface VeiculoDoContexto extends VeiculoCampo {
  situacao: SemanaCampo | null;
}

export interface ContextoOk {
  tipo: 'ok';
  condutorId: string;
  nome: string;
  primeiroNome: string;
  filial: string | null;
  filialId: string | null;
  departamento: string | null;
  veiculos: VeiculoDoContexto[];
  veiculoAtual: VeiculoDoContexto | null;
  situacaoChecklist: SemanaCampo | null;
  simulado: boolean;
}

export type ContextoCampo =
  | ContextoOk
  | { tipo: 'sem_sessao' }
  | { tipo: 'sem_cadastro' }
  | { tipo: 'proibido' }
  | { tipo: 'erro'; mensagem: string };

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

/** condutor_id do GET /me; na sessão simulada (dev), SESSAO_SIMULADA_CONDUTOR_ID. */
export async function condutorDaSessao(
  api: Pick<CampoApi, 'me'>,
  env: Env = process.env,
): Promise<string | null> {
  const me = await api.me();
  if (me.condutorId) return me.condutorId;
  return sessaoSimuladaAtiva(env) ? env.SESSAO_SIMULADA_CONDUTOR_ID || null : null;
}

export async function carregarContextoCampo({
  api,
  veiculoCookie,
  agora = new Date(),
  env = process.env,
}: {
  api: Pick<CampoApi, 'me' | 'condutor' | 'veiculosDoCondutor' | 'semana' | 'checklists'>;
  veiculoCookie?: string;
  agora?: Date;
  env?: Env;
}): Promise<ContextoCampo> {
  try {
    const condutorId = await condutorDaSessao(api, env);
    if (!condutorId) return { tipo: 'sem_cadastro' };
    const [condutor, lista] = await Promise.all([
      api.condutor(condutorId),
      api.veiculosDoCondutor(condutorId),
    ]);
    const veiculos: VeiculoDoContexto[] = await Promise.all(
      lista.map(async (v) => ({
        ...v,
        situacao: await obterSituacao(api, v, agora).catch(() => null),
      })),
    );
    const veiculoAtual = veiculos.find((v) => v.id === veiculoCookie) ?? veiculos[0] ?? null;
    return {
      tipo: 'ok',
      condutorId,
      nome: condutor.nome,
      primeiroNome: primeiroNome(condutor.nome),
      filial: condutor.filial,
      filialId: condutor.filialId,
      departamento: veiculoAtual?.situacao?.departamento ?? null,
      veiculos,
      veiculoAtual,
      situacaoChecklist: veiculoAtual?.situacao ?? null,
      simulado: condutor.simulado,
    };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return { tipo: 'sem_sessao' };
    if (e instanceof ApiError && e.status === 403) return { tipo: 'proibido' };
    if (e instanceof ApiError && e.status === 404) return { tipo: 'sem_cadastro' };
    return {
      tipo: 'erro',
      mensagem: e instanceof ApiError ? e.message : 'Não foi possível carregar seus dados.',
    };
  }
}

/** Opções do vSwitch: "{placa} · {modelo}", com " · bloqueado" quando for o caso. */
export function opcoesVeiculos(veiculos: VeiculoDoContexto[]): { id: string; rotulo: string }[] {
  return veiculos.map((v) => ({
    id: v.id,
    rotulo: `${formatarPlaca(v.placa)} · ${v.modelo}${v.situacao?.status === 'bloqueado' ? ' · bloqueado' : ''}`,
  }));
}

const fHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Cuiaba',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
/** "07:42" no fuso de Cuiabá. */
export const horaCuiaba = (d: Date) => fHora.format(d);

/** O veículo escolhido é mesmo da pessoa? (a troca nunca confia no id que vem do navegador) */
export function veiculoDaPessoa(ctx: ContextoCampo, veiculoId: unknown): string | null {
  if (ctx.tipo !== 'ok' || typeof veiculoId !== 'string') return null;
  return ctx.veiculos.some((v) => v.id === veiculoId) ? veiculoId : null;
}

/** Link do agente no WhatsApp (WHATSAPP_AGENTE_NUMERO, só dígitos); sem a variável, null. */
export function linkWhatsappAgente(env: Env = process.env): string | null {
  const numero = (env.WHATSAPP_AGENTE_NUMERO ?? '').replace(/\D/g, '');
  return numero.length >= 10 ? `https://wa.me/${numero}` : null;
}

/** Contexto da requisição atual (layout e página dividem a mesma busca). */
export const obterContextoCampo = cache(async (): Promise<ContextoCampo> => {
  const { cookies } = await import('next/headers');
  const jar = await cookies();
  return carregarContextoCampo({
    api: obterCampoApi('pagina'),
    veiculoCookie: jar.get(COOKIE_VEICULO_CAMPO)?.value,
  });
});

/**
 * Guarda das abas Postos, Chamados e Cadastro: redireciona para /campo quando o veículo
 * atual está bloqueado ou em aprovação (esconder a aba não basta).
 */
export function deveRedirecionarParaInicio(ctx: ContextoCampo): boolean {
  return ctx.tipo === 'ok' && travaApp(ctx.situacaoChecklist?.status);
}

/** Para onde a página manda: 401 → /login; aba travada → /campo; senão, null. */
export function destinoDaPagina(ctx: ContextoCampo, abaTravavel: boolean): string | null {
  if (ctx.tipo === 'sem_sessao') return '/login';
  if (abaTravavel && deveRedirecionarParaInicio(ctx)) return '/campo';
  return null;
}

/** Contexto da página, com os redirects do servidor já aplicados. */
export async function contextoDaPagina(abaTravavel = false): Promise<ContextoCampo> {
  const ctx = await obterContextoCampo();
  const destino = destinoDaPagina(ctx, abaTravavel);
  if (destino) {
    const { redirect } = await import('next/navigation');
    redirect(destino);
  }
  return ctx;
}
