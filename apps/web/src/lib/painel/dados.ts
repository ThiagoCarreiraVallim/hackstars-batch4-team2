// Carrega o que o painel e os detalhes precisam do C3, em paralelo: gastos e bloqueios por
// todas as dimensões (a tela recorta), os totais do período anterior, as opções dos filtros
// e, para quem vê a rede, a base por empresa (12 meses completos).
import type {
  Bloqueios,
  Gastos,
  IndicadoresApi,
  OpcoesIndicadores,
  ResumoEmpresas,
} from '../indicadores/api';
import { consulta, type FiltrosPainel } from './filtros';
import { atalhosPeriodo, periodoAnterior, type Periodo } from './periodo';

export const AGRUPAR_GASTOS = [
  'mes',
  'empresa',
  'cidade',
  'filial',
  'departamento',
  'categoria',
  'combustivel',
  'frota',
];
export const AGRUPAR_BLOQUEIOS = [
  'mes',
  'empresa',
  'cidade',
  'filial',
  'departamento',
  'regra',
  'veiculo',
  'condutor',
];

export interface DadosPainel {
  periodo: Periodo;
  anterior: { de: string; ate: string };
  gastos: Gastos;
  /** Período anterior agrupado por categoria (para a variação). */
  gastosAnterior: Gastos;
  bloqueios: Bloqueios;
  /** Total de bloqueios no período anterior. */
  bloqueiosAnterior: number;
  opcoes: OpcoesIndicadores;
  /** Base por empresa (só para quem vê a rede). */
  empresas: ResumoEmpresas | null;
}

export async function carregarPainel(
  api: IndicadoresApi,
  filtros: FiltrosPainel,
  periodo: Periodo,
  opts: { comEmpresas: boolean; agora: Date },
): Promise<DadosPainel> {
  const anterior = periodoAnterior(periodo);
  const atual = consulta(filtros, periodo);
  const antes = consulta(filtros, anterior);
  const doze = atalhosPeriodo(opts.agora)[0]!;
  const [gastos, gastosAnterior, bloqueios, bloqAnt, opcoes, empresas] = await Promise.all([
    api.gastos(atual, AGRUPAR_GASTOS),
    api.gastos(antes, ['categoria']),
    api.bloqueios(atual, AGRUPAR_BLOQUEIOS),
    api.bloqueios(antes, ['mes']),
    api.opcoes(),
    opts.comEmpresas ? api.empresas(doze.de, doze.ate) : Promise.resolve(null),
  ]);
  return {
    periodo,
    anterior,
    gastos,
    gastosAnterior,
    bloqueios,
    bloqueiosAnterior: bloqAnt.linhas.reduce((t, l) => t + l.quantidade, 0),
    opcoes,
    empresas,
  };
}
