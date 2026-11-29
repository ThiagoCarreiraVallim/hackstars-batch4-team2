// Monta o que as páginas do painel (/painel, /gastos/[indicador], /bloqueios) precisam: lê os
// filtros e o período da URL, carrega o C3 e prepara as props da barra de filtros.
import type { Role } from '@frota/auth';
import type { FiltroPainelProps } from '@/components/painel/filtro-painel';
import type { IndicadoresApi } from '../indicadores/api';
import { carregarPainel } from './dados';
import {
  dimensaoLocal,
  escopoPainel,
  filtrosAtivos,
  lerFiltros,
  resumoFiltros,
  vePorEmpresa,
  type Busca,
  type EscopoPainel,
  type FiltrosPainel,
} from './filtros';
import { atalhosPeriodo, mesesSelecionaveis, periodoDe } from './periodo';
import type { ContextoPainel } from './visoes';

export type PaginaPainel =
  | {
      ok: true;
      ctx: ContextoPainel;
      filtro: FiltroPainelProps;
      filtros: FiltrosPainel;
      escopo: EscopoPainel;
    }
  | { ok: false; erro: unknown };

export async function carregarPagina(
  api: IndicadoresApi,
  busca: Busca,
  sessao: { papeis: readonly Role[] } | null,
  agora: Date,
): Promise<PaginaPainel> {
  const escopo = escopoPainel(sessao);
  const filtros = lerFiltros(busca, escopo);
  const periodo = periodoDe(busca, agora);
  try {
    const dados = await carregarPainel(api, filtros, periodo, {
      comEmpresas: vePorEmpresa(sessao),
      agora,
    });
    return {
      ok: true,
      ctx: { dados, local: dimensaoLocal(escopo, filtros), busca },
      filtros,
      escopo,
      filtro: {
        opcoes: dados.opcoes,
        filtros,
        periodo,
        atalhos: atalhosPeriodo(agora),
        meses: mesesSelecionaveis(agora),
        escopo,
        resumo: resumoFiltros(filtros, periodo, dados.opcoes, escopo),
        ativos: filtrosAtivos(filtros, periodo),
      },
    };
  } catch (erro) {
    return { ok: false, erro };
  }
}
