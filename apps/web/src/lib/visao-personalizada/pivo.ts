// Tabela dinâmica (protótipo `pivot`/`pivotTable`/`persVals`): filtros múltiplos por valores
// marcados, agregação por linhas × colunas e totais. Puro: recebe as linhas já lidas da C3.
import { rotuloMes } from '../painel/periodo';
import {
  LIMITE_COLUNAS,
  LIMITE_LINHAS,
  LIMITE_LINHAS_MES,
  type ConfigVisao,
  type DimensaoVisao,
  type IndicadorVisao,
} from './config';

/** Chave de um valor ausente na C3 (ex.: veículo sem departamento). */
export const SEM_VALOR = '__sem__';

/** Uma linha da C3: chave de cada dimensão pedida (id quando há) e as medidas. */
export interface Registro {
  d: Partial<Record<DimensaoVisao, string>>;
  valor: number;
  litros: number;
  quantidade: number;
}

export interface OrigemGastos {
  combustivel: 'prime';
  manutencao: 'planilha' | 'simulado';
  locacao: 'planilha' | 'simulado';
}

/** Filtros simples mandados à C3 (só quando o filtro da dimensão tem um valor). */
export interface ConsultaC3 {
  empresa?: string;
  cidade?: string;
  filialId?: string;
  departamento?: string;
}

/** Resposta da C3 pronta para a tabela dinâmica (serializável: vai do servidor ao cliente). */
export interface DadosVisao {
  fonte: 'gastos' | 'bloqueios';
  periodo: { de: string; ate: string };
  agrupar: DimensaoVisao[];
  consulta: ConsultaC3;
  registros: Registro[];
  /** Rótulo de cada chave, por dimensão. */
  rotulos: Partial<Record<DimensaoVisao, Record<string, string>>>;
  /** Só nos gastos. */
  origem: OrigemGastos | null;
  /** Fixture sintética (C3 fora do ar em dev/teste). */
  fixture: boolean;
}

const SEM_ROTULO: Record<DimensaoVisao, string> = {
  mes: 'Sem mês',
  empresa: 'Sem empresa',
  filial: 'Sem filial',
  cidade: 'Sem cidade',
  departamento: 'Sem departamento',
  categoria: 'Sem tipo',
  combustivel: 'Sem combustível',
  frota: 'Sem frota',
  regra: 'Sem regra',
  veiculo: 'Sem veículo',
  condutor: 'Sem condutor',
};

/** Rótulo de uma chave na tela ("2026-01" → "jan/26", uuid → nome). */
export function rotuloDe(dados: DadosVisao, dim: DimensaoVisao, chave: string): string {
  if (chave === SEM_VALOR) return SEM_ROTULO[dim];
  if (dim === 'mes') return rotuloMes(chave);
  return dados.rotulos[dim]?.[chave] ?? chave;
}

export function medidaDe(indicador: IndicadorVisao, r: Registro): number {
  if (indicador === 'litros') return r.litros;
  if (indicador === 'bloqueios') return r.quantidade;
  return r.valor;
}

/** O registro passa nos filtros (ausente = todos; [] = nenhum), menos o de `exceto`. */
export function passaFiltros(
  r: Registro,
  filtros: ConfigVisao['filtros'],
  exceto?: DimensaoVisao,
): boolean {
  for (const [d, valores] of Object.entries(filtros) as [DimensaoVisao, string[] | undefined][]) {
    if (!valores || d === exceto) continue;
    if (!valores.includes(r.d[d] ?? SEM_VALOR)) return false;
  }
  return true;
}

export interface Pivo {
  /** Todas as chaves de linha, já ordenadas (mês cronológico; demais por total). */
  linhas: string[];
  /** Todas as chaves de coluna, ordenadas; vazio quando não há colunas. */
  colunas: string[];
  /** Valor da célula; sem coluna, o total da linha. */
  valor: (linha: string, coluna?: string | null) => number;
  totalLinha: (linha: string) => number;
  totalColuna: (coluna: string) => number;
  total: number;
}

const chaveCelula = (l: string, c: string) => `${l}\u0000${c}`;

function ordenar(chaves: Iterable<string>, dim: DimensaoVisao, total: (k: string) => number) {
  return [...chaves].sort((a, b) => {
    if (a === SEM_VALOR || b === SEM_VALOR) return a === SEM_VALOR ? 1 : -1;
    if (dim === 'mes') return a.localeCompare(b);
    return total(b) - total(a) || a.localeCompare(b, 'pt-BR');
  });
}

/** Aplica os filtros e agrega pela(s) dimensão(ões) da configuração. */
export function montarPivo(dados: DadosVisao, config: ConfigVisao): Pivo {
  const celulas = new Map<string, number>();
  const porLinha = new Map<string, number>();
  const porColuna = new Map<string, number>();
  let total = 0;
  for (const r of dados.registros) {
    if (!passaFiltros(r, config.filtros)) continue;
    const v = medidaDe(config.indicador, r);
    const l = r.d[config.linhas] ?? SEM_VALOR;
    porLinha.set(l, (porLinha.get(l) ?? 0) + v);
    total += v;
    if (config.colunas) {
      const c = r.d[config.colunas] ?? SEM_VALOR;
      porColuna.set(c, (porColuna.get(c) ?? 0) + v);
      const k = chaveCelula(l, c);
      celulas.set(k, (celulas.get(k) ?? 0) + v);
    }
  }
  const totalLinha = (l: string) => porLinha.get(l) ?? 0;
  const totalColuna = (c: string) => porColuna.get(c) ?? 0;
  return {
    linhas: ordenar(porLinha.keys(), config.linhas, totalLinha),
    colunas: config.colunas ? ordenar(porColuna.keys(), config.colunas, totalColuna) : [],
    valor: (l, c) => (c ? (celulas.get(chaveCelula(l, c)) ?? 0) : totalLinha(l)),
    totalLinha,
    totalColuna,
    total,
  };
}

export interface ValorDimensao {
  chave: string;
  rotulo: string;
}

/**
 * Valores dos checkboxes de uma dimensão, com todos os OUTROS filtros aplicados (como
 * `persVals`): o que a pessoa desmarcou nesta dimensão continua na lista para remarcar.
 */
export function valoresDaDimensao(
  dados: DadosVisao,
  config: ConfigVisao,
  dim: DimensaoVisao,
): ValorDimensao[] {
  const chaves = new Set<string>();
  for (const r of dados.registros) {
    if (passaFiltros(r, config.filtros, dim)) chaves.add(r.d[dim] ?? SEM_VALOR);
  }
  const lista = [...chaves].map((chave) => ({ chave, rotulo: rotuloDe(dados, dim, chave) }));
  return lista.sort((a, b) => {
    if (a.chave === SEM_VALOR || b.chave === SEM_VALOR) return a.chave === SEM_VALOR ? 1 : -1;
    return dim === 'mes'
      ? a.chave.localeCompare(b.chave)
      : a.rotulo.localeCompare(b.rotulo, 'pt-BR');
  });
}

export interface RecorteTabela {
  linhas: string[];
  colunas: string[];
  avisos: string[];
}

/**
 * O que cabe na tabela da tela: até 20 linhas (12 quando é mês, os mais recentes) e 12
 * colunas. Os totais continuam sendo de tudo; o CSV leva tudo.
 */
export function recortarTabela(pivo: Pivo, config: ConfigVisao): RecorteTabela {
  const avisos: string[] = [];
  const recortar = (chaves: string[], dim: DimensaoVisao | null, limite: number) =>
    dim === 'mes' ? chaves.slice(-limite) : chaves.slice(0, limite);
  const limiteLinhas = config.linhas === 'mes' ? LIMITE_LINHAS_MES : LIMITE_LINHAS;
  const colunas = recortar(pivo.colunas, config.colunas, LIMITE_COLUNAS);
  const linhas = recortar(pivo.linhas, config.linhas, limiteLinhas);
  if (colunas.length < pivo.colunas.length) {
    avisos.push(`Mostrando ${colunas.length} de ${pivo.colunas.length} colunas.`);
  }
  if (linhas.length < pivo.linhas.length) {
    avisos.push(`Mostrando ${linhas.length} de ${pivo.linhas.length} linhas.`);
  }
  return { linhas, colunas, avisos };
}
