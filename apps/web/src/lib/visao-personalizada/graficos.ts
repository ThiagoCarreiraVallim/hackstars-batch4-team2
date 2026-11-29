// Dados dos gráficos da visão personalizada para os wrappers de @frota/ui. As séries ganham
// chaves seguras para CSS (`s0`, `s1`…), já que a chave da C3 pode ser uuid ou texto livre.
// Cores: tipos de gasto e combustíveis com a paleta fixa da marca; o resto em sequência.
import type { ChartConfig, LinhaGrafico } from '@frota/ui';
import {
  LIMITE_LINHAS,
  MAX_FATIAS,
  MAX_SEPARADOS,
  MAX_SERIES,
  graficoEfetivo,
  type ConfigVisao,
  type DimensaoVisao,
} from './config';
import { rotuloDe, type DadosVisao, type Pivo } from './pivo';

const PALETA = [1, 2, 3, 4, 5, 6].map((n) => `var(--chart-${n})`);
const COR_FIXA: Partial<Record<DimensaoVisao, Record<string, string>>> = {
  categoria: {
    combustivel: 'var(--chart-1)',
    manutencao: 'var(--chart-2)',
    locacao: 'var(--chart-3)',
  },
  combustivel: {
    etanol: 'var(--chart-4)',
    gasolina: 'var(--chart-5)',
    diesel: 'var(--chart-6)',
  },
};

export function corDaSerie(dim: DimensaoVisao | null, chave: string, indice: number): string {
  return (dim && COR_FIXA[dim]?.[chave]) ?? PALETA[indice % PALETA.length]!;
}

export interface FatiaLegenda {
  chave: string;
  rotulo: string;
  valor: number;
  cor: string;
}

export type DadosGrafico =
  | { tipo: 'nenhum' }
  | { tipo: 'aviso'; mensagem: string }
  | {
      tipo: 'barras' | 'linha';
      dados: LinhaGrafico[];
      config: ChartConfig;
      series: string[];
      nota?: string;
    }
  | { tipo: 'horizontais'; dados: LinhaGrafico[]; config: ChartConfig; nota?: string }
  | {
      tipo: 'pizza';
      dados: LinhaGrafico[];
      config: ChartConfig;
      legenda: FatiaLegenda[];
      total: number;
      nota?: string;
    }
  | {
      tipo: 'separados';
      graficos: { titulo: string; dados: LinhaGrafico[]; config: ChartConfig }[];
      nota?: string;
    };

const notaDe = (mostrados: number, total: number, oQue: string) =>
  total > mostrados ? `O gráfico mostra ${mostrados} de ${total} ${oQue}.` : undefined;

/** Séries no tempo (linhas = mês): uma por coluna (até `max`) ou só o total. */
function porMes(pivo: Pivo, config: ConfigVisao, dados: DadosVisao, max: number) {
  const colunas = pivo.colunas.slice(0, max);
  const series = config.colunas ? colunas.map((_, i) => `s${i}`) : ['s0'];
  const grafico: ChartConfig = config.colunas
    ? Object.fromEntries(
        colunas.map((c, i) => [
          `s${i}`,
          { label: rotuloDe(dados, config.colunas!, c), color: corDaSerie(config.colunas, c, i) },
        ]),
      )
    : { s0: { label: 'Total', color: PALETA[0]! } };
  const linhas: LinhaGrafico[] = pivo.linhas.map((l) => ({
    rotulo: rotuloDe(dados, 'mes', l),
    ...(config.colunas
      ? Object.fromEntries(colunas.map((c, i) => [`s${i}`, pivo.valor(l, c)]))
      : { s0: pivo.totalLinha(l) }),
  }));
  return { dados: linhas, config: grafico, series, colunas };
}

export function dadosDoGrafico(pivo: Pivo, config: ConfigVisao, dados: DadosVisao): DadosGrafico {
  if (pivo.linhas.length === 0) return { tipo: 'nenhum' };
  const efetivo = graficoEfetivo(config);
  switch (efetivo.tipo) {
    case 'tabela':
      return { tipo: 'nenhum' };
    case 'aviso':
      return efetivo;
    case 'linha':
    case 'barras': {
      if (efetivo.tipo === 'barras' && efetivo.orientacao === 'horizontal') {
        const linhas = pivo.linhas.slice(0, LIMITE_LINHAS);
        return {
          tipo: 'horizontais',
          dados: linhas.map((l) => ({
            rotulo: rotuloDe(dados, config.linhas, l),
            s0: pivo.totalLinha(l),
          })),
          config: { s0: { label: 'Total', color: PALETA[0]! } },
          nota: notaDe(linhas.length, pivo.linhas.length, 'linhas'),
        };
      }
      const s = porMes(pivo, config, dados, MAX_SERIES);
      return {
        tipo: efetivo.tipo,
        dados: s.dados,
        config: s.config,
        series: s.series,
        nota: notaDe(s.colunas.length, pivo.colunas.length, 'colunas'),
      };
    }
    case 'pizza': {
      const maiores = [...pivo.linhas]
        .sort((a, b) => pivo.totalLinha(b) - pivo.totalLinha(a))
        .slice(0, MAX_FATIAS);
      const legenda = maiores.map((l, i) => ({
        chave: `f${i}`,
        rotulo: rotuloDe(dados, config.linhas, l),
        valor: pivo.totalLinha(l),
        cor: corDaSerie(config.linhas, l, i),
      }));
      return {
        tipo: 'pizza',
        dados: legenda.map((f) => ({ fatia: f.chave, valor: f.valor })),
        config: Object.fromEntries(
          legenda.map((f) => [f.chave, { label: f.rotulo, color: f.cor }]),
        ),
        legenda,
        total: legenda.reduce((t, f) => t + f.valor, 0),
        nota: notaDe(maiores.length, pivo.linhas.length, 'linhas (as maiores pelo total)'),
      };
    }
    case 'separados': {
      const s = porMes(pivo, config, dados, MAX_SEPARADOS);
      return {
        tipo: 'separados',
        graficos: s.series.map((serie) => ({
          titulo: String(s.config[serie]!.label),
          dados: s.dados.map((d) => ({ rotulo: d.rotulo, [serie]: d[serie] })),
          config: { [serie]: s.config[serie]! },
        })),
        nota: notaDe(s.colunas.length, pivo.colunas.length, 'colunas'),
      };
    }
  }
}
