// O que a página /visao-personalizada precisa: a configuração da URL (`?v=`), os dados da C3
// e as visões salvas de quem está logado.
import type { IndicadoresApi } from '../indicadores/api';
import { atalhosPeriodo, mesesSelecionaveis, type Atalho } from '../painel/periodo';
import { configPadrao, type ConfigVisao } from './config';
import { carregarDados, type ResultadoFonte } from './fonte';
import { decodificarVisao } from './url';
import type { RepositorioVisoes, VisaoSalva } from './visoes-salvas';

type Busca = Record<string, string | string[] | undefined>;

export interface PaginaVisao {
  config: ConfigVisao;
  resultado: ResultadoFonte;
  /** null = não foi possível ler as visões salvas (a tabela continua funcionando). */
  visoes: VisaoSalva[] | null;
  atalhos: Atalho[];
  /** Meses dos seletores de/até, do mais novo para o mais antigo. */
  meses: string[];
}

export async function carregarPaginaVisao(opcoes: {
  busca: Busca;
  agora: Date;
  simulada: boolean;
  indicadores: Pick<IndicadoresApi, 'gastos' | 'bloqueios'>;
  visoes: RepositorioVisoes;
}): Promise<PaginaVisao> {
  const v = Array.isArray(opcoes.busca.v) ? opcoes.busca.v[0] : opcoes.busca.v;
  const config = decodificarVisao(v) ?? configPadrao(opcoes.agora);
  const [resultado, visoes] = await Promise.all([
    carregarDados(opcoes.indicadores, config, { simulada: opcoes.simulada }),
    opcoes.visoes.listar().catch(() => null),
  ]);
  return {
    config,
    resultado,
    visoes,
    atalhos: atalhosPeriodo(opcoes.agora),
    meses: mesesSelecionaveis(opcoes.agora),
  };
}
