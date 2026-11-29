'use server';
// Server Actions da visão personalizada: salvar (cria ou, com o mesmo nome, atualiza), apagar
// e carregar os valores de um filtro. Papel conferido aqui; a API confere de novo e audita.
import { nomeVisaoSchema } from '@frota/domain';
import { obterSessao } from '../sessao';
import { indicadoresDaSessao, podeUsarVisao, visoesDaSessao } from './cliente';
import { configVisaoSchema, normalizarConfig, type DimensaoVisao } from './config';
import { carregarValores } from './fonte';
import { valoresDaDimensao, type ValorDimensao } from './pivo';
import { ApiError, nomeAutomatico, type VisaoSalva } from './visoes-salvas';

export type ResultadoVisoes =
  | { ok: true; mensagem: string; visoes: VisaoSalva[]; salva?: VisaoSalva }
  | { ok: false; mensagem: string };

const SEM_PERFIL = 'Seu perfil não usa a visão personalizada.';

async function sessaoPermitida() {
  const sessao = await obterSessao();
  return sessao && podeUsarVisao(sessao) ? sessao : null;
}

function falha(erro: unknown): ResultadoVisoes {
  if (erro instanceof ApiError) return { ok: false, mensagem: erro.message };
  throw erro;
}

export async function salvarVisaoAcao(nome: string, config: unknown): Promise<ResultadoVisoes> {
  const sessao = await sessaoPermitida();
  if (!sessao) return { ok: false, mensagem: SEM_PERFIL };
  const lida = configVisaoSchema.safeParse(config);
  if (!lida.success) return { ok: false, mensagem: 'Configuração da visão inválida.' };
  const repo = visoesDaSessao(sessao, 'acao');
  try {
    const existentes = await repo.listar();
    const texto = typeof nome === 'string' ? nome.trim() : '';
    const nomeLido = nomeVisaoSchema.safeParse(texto || nomeAutomatico(existentes));
    if (!nomeLido.success) return { ok: false, mensagem: nomeLido.error.issues[0]!.message };
    const final = nomeLido.data;
    const mesma = existentes.find((v) => v.nome.toLowerCase() === final.toLowerCase());
    const cfg = normalizarConfig(lida.data);
    const salva = mesma
      ? await repo.atualizar(mesma.id, { config: cfg })
      : await repo.criar(final, cfg);
    return {
      ok: true,
      mensagem: `${mesma ? 'Visão atualizada' : 'Visão salva'}: ${salva.nome}`,
      visoes: await repo.listar(),
      salva,
    };
  } catch (erro) {
    return falha(erro);
  }
}

export async function apagarVisaoAcao(id: string): Promise<ResultadoVisoes> {
  const sessao = await sessaoPermitida();
  if (!sessao) return { ok: false, mensagem: SEM_PERFIL };
  if (typeof id !== 'string' || !id) return { ok: false, mensagem: 'Visão não encontrada.' };
  const repo = visoesDaSessao(sessao, 'acao');
  try {
    await repo.apagar(id);
    return { ok: true, mensagem: 'Visão apagada.', visoes: await repo.listar() };
  } catch (erro) {
    return falha(erro);
  }
}

export type ResultadoValores = { ok: true; valores: ValorDimensao[] } | { ok: false };

/** Valores dos checkboxes de uma dimensão que a resposta principal não trouxe. */
export async function valoresDimensaoAcao(
  config: unknown,
  dim: DimensaoVisao,
): Promise<ResultadoValores> {
  const sessao = await sessaoPermitida();
  const lida = configVisaoSchema.safeParse(config);
  if (!sessao || !lida.success) return { ok: false };
  const cfg = normalizarConfig(lida.data);
  const api = indicadoresDaSessao(sessao, 'acao');
  const r = await carregarValores(api, cfg, dim, { simulada: sessao.simulada });
  if (!r.ok || !r.dados.agrupar.includes(dim)) return { ok: false };
  return { ok: true, valores: valoresDaDimensao(r.dados, cfg, dim) };
}
