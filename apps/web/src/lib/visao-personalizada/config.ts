// Regras da configuração da visão personalizada (protótipo `persPage`): o schema e os rótulos
// vêm de @frota/domain (a API valida o que se salva com o mesmo schema).
import {
  dimensoesDoIndicador,
  type ConfigVisao,
  type DimensaoVisao,
  type IndicadorVisao,
} from '@frota/domain';
import { atalhosPeriodo } from '../painel/periodo';

export {
  DIMENSOES_VISAO,
  GRAFICOS_VISAO,
  INDICADORES_VISAO,
  MAX_NOME_VISAO,
  MAX_VISOES_SALVAS,
  ROTULOS_DIMENSAO_VISAO,
  ROTULOS_GRAFICO_VISAO,
  ROTULOS_INDICADOR_VISAO,
  configVisaoSchema,
  dimensoesDoIndicador,
  type ConfigVisao,
  type DimensaoVisao,
  type GraficoVisao,
  type IndicadorVisao,
} from '@frota/domain';

/** Tabela: até 20 linhas (12 quando as linhas são meses) e 12 colunas. */
export const LIMITE_LINHAS = 20;
export const LIMITE_LINHAS_MES = 12;
export const LIMITE_COLUNAS = 12;
/** Barras verticais e linha: até 8 séries (colunas). */
export const MAX_SERIES = 8;
/** Pizza: só as 8 maiores linhas. */
export const MAX_FATIAS = 8;
/** Separados: no máximo 9 pequenos gráficos. */
export const MAX_SEPARADOS = 9;

export const MSG_LINHA_EXIGE_MES = 'Para ver em linha, escolha Mês nas linhas.';

/** Visão inicial: gasto por mês e tipo de gasto nos 12 meses completos. */
export function configPadrao(agora: Date): ConfigVisao {
  const { de, ate } = atalhosPeriodo(agora)[0]!;
  return {
    versao: 1,
    indicador: 'gasto',
    grafico: 'barras',
    linhas: 'mes',
    colunas: 'categoria',
    filtros: {},
    periodo: { de, ate },
  };
}

/** Dimensões dos seletores: em litros, "Tipo de gasto" some (é sempre combustível). */
export function dimensoesSelecionaveis(indicador: IndicadorVisao): DimensaoVisao[] {
  const dims = dimensoesDoIndicador(indicador);
  return indicador === 'litros' ? dims.filter((d) => d !== 'categoria') : [...dims];
}

/**
 * Ajusta a configuração às regras do protótipo: linhas e colunas dentro das dimensões do
 * indicador (e diferentes entre si), filtros só de dimensões que existem e, em litros, o
 * filtro de tipo de gasto travado em combustível.
 */
export function normalizarConfig(config: ConfigVisao): ConfigVisao {
  const dims = dimensoesDoIndicador(config.indicador);
  const selecionaveis = dimensoesSelecionaveis(config.indicador);
  const linhas = selecionaveis.includes(config.linhas) ? config.linhas : selecionaveis[0]!;
  const colunas =
    config.colunas && config.colunas !== linhas && selecionaveis.includes(config.colunas)
      ? config.colunas
      : null;
  const filtros: ConfigVisao['filtros'] = {};
  for (const d of dims) {
    const valores = config.filtros[d];
    if (valores) filtros[d] = [...new Set(valores)];
  }
  if (config.indicador === 'litros') filtros.categoria = ['combustivel'];
  return { ...config, linhas, colunas, filtros };
}

export type GraficoEfetivo =
  | { tipo: 'tabela' }
  | { tipo: 'barras'; orientacao: 'vertical' | 'horizontal' }
  | { tipo: 'separados' }
  | { tipo: 'linha' }
  | { tipo: 'pizza' }
  | { tipo: 'aviso'; mensagem: string };

/**
 * O que a tela desenha para o gráfico escolhido: linha exige mês nas linhas; separados exige
 * mês nas linhas e uma coluna (senão vira barras); barras com mês são verticais, sem mês são
 * horizontais pelo total da linha.
 */
export function graficoEfetivo(config: ConfigVisao): GraficoEfetivo {
  const porMes = config.linhas === 'mes';
  switch (config.grafico) {
    case 'tabela':
      return { tipo: 'tabela' };
    case 'pizza':
      return { tipo: 'pizza' };
    case 'linha':
      return porMes ? { tipo: 'linha' } : { tipo: 'aviso', mensagem: MSG_LINHA_EXIGE_MES };
    case 'separados':
      if (porMes && config.colunas) return { tipo: 'separados' };
      return { tipo: 'barras', orientacao: porMes ? 'vertical' : 'horizontal' };
    case 'barras':
      return { tipo: 'barras', orientacao: porMes ? 'vertical' : 'horizontal' };
  }
}

/** Quais dimensões a C3 precisa agrupar: linhas, colunas e toda dimensão com filtro. */
export function agruparDaConfig(config: ConfigVisao): DimensaoVisao[] {
  const pedidas = new Set<DimensaoVisao>([config.linhas]);
  if (config.colunas) pedidas.add(config.colunas);
  for (const [d, valores] of Object.entries(config.filtros)) {
    if (valores) pedidas.add(d as DimensaoVisao);
  }
  return dimensoesDoIndicador(config.indicador).filter((d) => pedidas.has(d));
}

/** Endpoint da C3 de cada indicador. */
export function fonteDoIndicador(indicador: IndicadorVisao): 'gastos' | 'bloqueios' {
  return indicador === 'bloqueios' ? 'bloqueios' : 'gastos';
}
