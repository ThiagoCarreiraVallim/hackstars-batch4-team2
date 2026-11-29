// Selo "Filial" do cabeçalho da gestão: as filiais da área da sessão (GET /filiais, já no
// escopo C4). Quem vê a frota inteira lê "Todas (N)"; o gestor de filial vê o nome da dele.
import { PAPEIS_SEM_RESTRICAO } from '@frota/auth';
import { ApiError, type FilialResumo, type OperacaoApi } from './api';

export type ResumoFiliais =
  { tipo: 'ok'; rotulo: string } | { tipo: 'nenhuma' } | { tipo: 'erro'; mensagem: string };

const veTudo = (papeis: readonly string[]) =>
  papeis.some((p) => (PAPEIS_SEM_RESTRICAO as readonly string[]).includes(p));

export function resumirFiliais(filiais: FilialResumo[], papeis: readonly string[]): ResumoFiliais {
  if (veTudo(papeis)) return { tipo: 'ok', rotulo: `Todas (${filiais.length})` };
  if (filiais.length === 0) return { tipo: 'nenhuma' };
  if (filiais.length === 1) return { tipo: 'ok', rotulo: filiais[0]!.nome };
  return { tipo: 'ok', rotulo: `${filiais.length} filiais` };
}

/** Falha da API não derruba a casca: o selo mostra "indisponível". */
export async function carregarResumoFiliais(
  api: Pick<OperacaoApi, 'filiais'>,
  papeis: readonly string[],
): Promise<ResumoFiliais> {
  try {
    return resumirFiliais(await api.filiais(), papeis);
  } catch (e) {
    return {
      tipo: 'erro',
      mensagem: e instanceof ApiError ? e.message : 'Resposta fora do formato esperado.',
    };
  }
}
