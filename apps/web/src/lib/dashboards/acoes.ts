'use server';
// Server Actions dos dashboards (#107). Papel conferido aqui; a API confere de novo (dono,
// consulta do perfil, argumentos) e audita. Entrada do navegador passa pelo zod antes (R7).
import {
  PAPEIS_DASHBOARD,
  argumentosWidgetSchema,
  nomeDashboardSchema,
  nomeFerramentaSchema,
  posicaoWidgetSchema,
  tituloWidgetSchema,
  visualGraficoSchema,
  visualWidgetSchema,
} from '@frota/domain';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { obterSessao } from '../sessao';
import { ApiError, type DashboardResumo } from './api';
import { MSG_SEM_PERFIL, obterDashboardsApi, podeVerDashboards } from './cliente';

export type Resultado<T = object> =
  ({ ok: true; mensagem: string } & T) | { ok: false; mensagem: string };

const MSG_INVALIDO = 'Dados inválidos.';

async function permitido(): Promise<boolean> {
  return podeVerDashboards(await obterSessao());
}

function falha(erro: unknown): { ok: false; mensagem: string } {
  if (erro instanceof ApiError) return { ok: false, mensagem: erro.message };
  throw erro;
}

const primeiraMensagem = (e: z.ZodError) => e.issues[0]?.message ?? MSG_INVALIDO;

const fixarEntrada = z.object({
  ferramenta: nomeFerramentaSchema,
  argumentos: argumentosWidgetSchema,
  titulo: tituloWidgetSchema.optional(),
  /** Tipo de gráfico escolhido no cartão (#134). */
  visual: visualGraficoSchema.optional(),
  /** Dashboard escolhido; ausente com `novoNome` = cria um; ausente sem ele = o mais recente. */
  dashboardId: z.uuid().optional(),
  novoNome: nomeDashboardSchema.optional(),
});
export type FixarEntrada = z.input<typeof fixarEntrada>;

/** "Fixar no painel" de um cartão do assistente. */
export async function fixarNoPainelAcao(
  entrada: FixarEntrada,
): Promise<Resultado<{ dashboardId: string; nome: string }>> {
  if (!(await permitido())) return { ok: false, mensagem: MSG_SEM_PERFIL };
  const lida = fixarEntrada.safeParse(entrada);
  if (!lida.success) return { ok: false, mensagem: primeiraMensagem(lida.error) };
  const { novoNome, dashboardId, ...consulta } = lida.data;
  const api = obterDashboardsApi('acao');
  try {
    if (novoNome) {
      const d = await api.criar(novoNome, [consulta]);
      revalidatePath('/dashboards');
      return {
        ok: true,
        mensagem: `Fixado no novo dashboard “${d.nome}”.`,
        dashboardId: d.id,
        nome: d.nome,
      };
    }
    const f = await api.fixar(consulta, dashboardId);
    revalidatePath('/dashboards');
    return {
      ok: true,
      mensagem: `Fixado em “${f.nome}”.`,
      dashboardId: f.dashboardId,
      nome: f.nome,
    };
  } catch (erro) {
    return falha(erro);
  }
}

/** Dashboards próprios (destinos do "Fixar no painel"). */
export async function meusDashboardsAcao(): Promise<
  Resultado<{ dashboards: Pick<DashboardResumo, 'id' | 'nome'>[] }>
> {
  if (!(await permitido())) return { ok: false, mensagem: MSG_SEM_PERFIL };
  try {
    const lista = await obterDashboardsApi('acao').listar();
    return {
      ok: true,
      mensagem: '',
      dashboards: lista.filter((d) => d.proprio).map((d) => ({ id: d.id, nome: d.nome })),
    };
  } catch (erro) {
    return falha(erro);
  }
}

export async function criarDashboardAcao(nome: string): Promise<Resultado<{ id: string }>> {
  if (!(await permitido())) return { ok: false, mensagem: MSG_SEM_PERFIL };
  const lido = nomeDashboardSchema.safeParse(nome);
  if (!lido.success) return { ok: false, mensagem: primeiraMensagem(lido.error) };
  try {
    const d = await obterDashboardsApi('acao').criar(lido.data);
    revalidatePath('/dashboards');
    return { ok: true, mensagem: `Dashboard “${d.nome}” criado.`, id: d.id };
  } catch (erro) {
    return falha(erro);
  }
}

const atualizarEntrada = z
  .object({
    id: z.uuid(),
    nome: nomeDashboardSchema.optional(),
    compartilhadoCom: z.array(z.enum(PAPEIS_DASHBOARD)).optional(),
  })
  .refine((d) => d.nome !== undefined || d.compartilhadoCom !== undefined, MSG_INVALIDO);

export async function atualizarDashboardAcao(
  entrada: z.input<typeof atualizarEntrada>,
): Promise<Resultado> {
  if (!(await permitido())) return { ok: false, mensagem: MSG_SEM_PERFIL };
  const lida = atualizarEntrada.safeParse(entrada);
  if (!lida.success) return { ok: false, mensagem: primeiraMensagem(lida.error) };
  const { id, ...dados } = lida.data;
  try {
    await obterDashboardsApi('acao').atualizar(id, dados);
    revalidatePath(`/dashboards/${id}`);
    revalidatePath('/dashboards');
    return {
      ok: true,
      mensagem: dados.compartilhadoCom !== undefined ? 'Compartilhamento salvo.' : 'Nome salvo.',
    };
  } catch (erro) {
    return falha(erro);
  }
}

export async function apagarDashboardAcao(id: string): Promise<Resultado> {
  if (!(await permitido())) return { ok: false, mensagem: MSG_SEM_PERFIL };
  if (!z.uuid().safeParse(id).success) return { ok: false, mensagem: MSG_INVALIDO };
  try {
    await obterDashboardsApi('acao').apagar(id);
    revalidatePath('/dashboards');
    return { ok: true, mensagem: 'Dashboard apagado.' };
  } catch (erro) {
    return falha(erro);
  }
}

const posicoesEntrada = z.object({
  id: z.uuid(),
  posicoes: z
    .array(z.object({ id: z.uuid(), posicao: posicaoWidgetSchema }))
    .min(1)
    .max(50),
});

export async function salvarPosicoesAcao(
  entrada: z.input<typeof posicoesEntrada>,
): Promise<Resultado> {
  if (!(await permitido())) return { ok: false, mensagem: MSG_SEM_PERFIL };
  const lida = posicoesEntrada.safeParse(entrada);
  if (!lida.success) return { ok: false, mensagem: primeiraMensagem(lida.error) };
  try {
    await obterDashboardsApi('acao').salvarPosicoes(lida.data.id, lida.data.posicoes);
    return { ok: true, mensagem: 'Grade salva.' };
  } catch (erro) {
    return falha(erro);
  }
}

export async function removerWidgetAcao(id: string, widgetId: string): Promise<Resultado> {
  if (!(await permitido())) return { ok: false, mensagem: MSG_SEM_PERFIL };
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(widgetId).success) {
    return { ok: false, mensagem: MSG_INVALIDO };
  }
  try {
    await obterDashboardsApi('acao').apagarWidget(id, widgetId);
    revalidatePath(`/dashboards/${id}`);
    return { ok: true, mensagem: 'Widget removido.' };
  } catch (erro) {
    return falha(erro);
  }
}

const visualEntrada = z.object({ id: z.uuid(), widgetId: z.uuid(), visual: visualWidgetSchema });

/** Troca o tipo de gráfico de um widget (#134, só o dono; a API confere de novo e audita). */
export async function mudarVisualWidgetAcao(
  entrada: z.input<typeof visualEntrada>,
): Promise<Resultado> {
  if (!(await permitido())) return { ok: false, mensagem: MSG_SEM_PERFIL };
  const lida = visualEntrada.safeParse(entrada);
  if (!lida.success) return { ok: false, mensagem: primeiraMensagem(lida.error) };
  try {
    await obterDashboardsApi('acao').mudarVisual(
      lida.data.id,
      lida.data.widgetId,
      lida.data.visual,
    );
    return { ok: true, mensagem: 'Tipo de gráfico salvo.' };
  } catch (erro) {
    return falha(erro);
  }
}
