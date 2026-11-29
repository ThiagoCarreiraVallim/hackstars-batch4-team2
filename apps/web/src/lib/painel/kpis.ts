// Indicadores (KPIs) do painel: a cadeia "Gasto total = Combustível + Manutenção + Locação"
// (como `chain`), o resumo do v14 e os de bloqueios.
import { somar } from './agregar';
import type { DadosPainel } from './dados';
import {
  formatarCompacto,
  formatarDecimal,
  formatarInteiro,
  fracao,
  variacao,
  type Variacao,
} from './formato';
import { rankingRegras, totaisPorCategoria, type Indicador } from './visoes';

export interface EloCadeia {
  id: Indicador;
  rotulo: string;
  valor: number;
  valorTexto: string;
  variacao: Variacao;
  /** Fração do gasto total (0..1). */
  pctTotal: number;
}

export function cadeia(dados: DadosPainel): EloCadeia[] {
  const t = totaisPorCategoria(dados);
  const elo = (id: Indicador, rotulo: string, valor: number, antes: number): EloCadeia => ({
    id,
    rotulo,
    valor,
    valorTexto: formatarCompacto(valor),
    variacao: variacao(valor, antes),
    pctTotal: fracao(valor, t.total),
  });
  return [
    elo('total', 'Gasto total', t.total, t.totalAntes),
    elo(
      'combustivel',
      'Combustível',
      t.atual.get('combustivel') ?? 0,
      t.antes.get('combustivel') ?? 0,
    ),
    elo('manutencao', 'Manutenção', t.atual.get('manutencao') ?? 0, t.antes.get('manutencao') ?? 0),
    elo('locacao', 'Locação', t.atual.get('locacao') ?? 0, t.antes.get('locacao') ?? 0),
  ];
}

export interface Kpi {
  id: string;
  rotulo: string;
  valor: string;
  detalhe?: string;
  tom?: 'neutro' | 'critico' | 'ok';
}

const pct = (f: number) => `${formatarDecimal(f * 100)} %`;

/** Resumo do v14: gasto com combustível, litros, abastecimentos e tentativas bloqueadas. */
export function kpisResumo(dados: DadosPainel): Kpi[] {
  const comb = dados.gastos.linhas.filter((l) => l.categoria === 'combustivel');
  const valor = somar(comb, (l) => l.valor);
  const litros = somar(comb, (l) => l.litros ?? 0);
  const abastecimentos = somar(comb, (l) => l.quantidade ?? 0);
  const bloqueios = somar(dados.bloqueios.linhas, (l) => l.quantidade);
  const meses = dados.periodo.meses.length;
  return [
    {
      id: 'gasto',
      rotulo: 'Gasto com combustível',
      valor: formatarCompacto(valor),
      detalhe: `${meses} ${meses === 1 ? 'mês' : 'meses'}`,
    },
    {
      id: 'litros',
      rotulo: 'Litros',
      valor: `${formatarInteiro(litros)} L`,
      detalhe: litros
        ? `R$ ${formatarDecimal(valor / litros)} por litro, em média`
        : 'sem abastecimento',
    },
    { id: 'abastecimentos', rotulo: 'Abastecimentos', valor: formatarInteiro(abastecimentos) },
    {
      id: 'bloqueios',
      rotulo: 'Tentativas bloqueadas',
      valor: formatarInteiro(bloqueios),
      detalhe: `${pct(fracao(bloqueios, bloqueios + abastecimentos))} do total de tentativas`,
      tom: bloqueios ? 'critico' : 'neutro',
    },
  ];
}

/** Aba Bloqueios do painel: total, principal motivo e média por mês. */
export function kpisBloqueiosPainel(dados: DadosPainel): Kpi[] {
  const total = somar(dados.bloqueios.linhas, (l) => l.quantidade);
  const principal = rankingRegras(dados.bloqueios.linhas, 1)[0];
  const meses = dados.periodo.meses.length;
  return [
    {
      id: 'total',
      rotulo: 'Tentativas bloqueadas',
      valor: formatarInteiro(total),
      tom: total ? 'critico' : 'neutro',
    },
    {
      id: 'motivo',
      rotulo: 'Principal motivo',
      valor: principal?.rotulo ?? '—',
      detalhe: principal ? `${formatarInteiro(principal.valor)} ocorrências` : undefined,
    },
    { id: 'media', rotulo: 'Média por mês', valor: formatarDecimal(meses ? total / meses : 0) },
  ];
}

/** Detalhe /bloqueios: período × anterior, regra que mais bloqueia e média por filial. */
export function kpisBloqueiosDetalhe(dados: DadosPainel, filiaisNoEscopo: number): Kpi[] {
  const total = somar(dados.bloqueios.linhas, (l) => l.quantidade);
  const antes = dados.bloqueiosAnterior;
  const principal = rankingRegras(dados.bloqueios.linhas, 1)[0];
  const comparacao =
    total === antes
      ? `igual ao período anterior (${formatarInteiro(antes)})`
      : `${total < antes ? 'menos' : 'mais'} que no período anterior (${formatarInteiro(antes)})`;
  return [
    {
      id: 'total',
      rotulo: 'Bloqueios no período',
      valor: formatarInteiro(total),
      detalhe: comparacao,
      tom: total > antes ? 'critico' : total < antes ? 'ok' : 'neutro',
    },
    {
      id: 'regra',
      rotulo: 'Regra que mais bloqueia',
      valor: principal?.rotulo ?? '—',
      detalhe: principal ? `${formatarInteiro(principal.valor)} ocorrências` : undefined,
    },
    {
      id: 'filial',
      rotulo: 'Média por filial',
      valor: formatarDecimal(filiaisNoEscopo ? total / filiaisNoEscopo : 0),
      detalhe: `${formatarInteiro(filiaisNoEscopo)} ${filiaisNoEscopo === 1 ? 'filial' : 'filiais'} no recorte`,
    },
  ];
}

/** Quantas filiais o recorte cobre (para a média por filial). */
export function filiaisNoRecorte(
  dados: DadosPainel,
  filtros: { empresa: string[]; filialId?: string; cidade?: string },
): number {
  if (filtros.filialId) return 1;
  return dados.opcoes.filiais.filter(
    (f) =>
      (!filtros.empresa.length || (f.empresaId && filtros.empresa.includes(f.empresaId))) &&
      (!filtros.cidade || f.cidade.toLowerCase() === filtros.cidade.toLowerCase()),
  ).length;
}
