// Painel em três visões (escopo atual): operacional, estratégica e diretoria. Mock no formato
// da API: GET /painel?visao=operacional|estrategica|diretoria responde em snake_case; a
// resposta passa pelo schema zod e vira camelCase para as telas. Números SIMULADOS, montados
// a partir dos outros mocks (chamados, conciliação, orçado × realizado, nota da frota).
import type { Tom } from '@frota/ui';
import { z } from 'zod';
import { obterConciliacao } from './financeiro';
import { obterNotaFrota } from './nota-frota';
import { listarChamados } from './operacao';
import { obterOrcadoRealizado } from './painel';
import { EMPRESAS_GRUPO, listarFiliais, listarVeiculos } from './veiculos';

export const VISOES_PAINEL = [
  { id: 'operacional', rotulo: 'Operacional', descricao: 'o que resolver hoje' },
  { id: 'estrategica', rotulo: 'Estratégica', descricao: 'consumo, custo e desvios do mês' },
  { id: 'diretoria', rotulo: 'Diretoria', descricao: 'poucos números e a Nota da Frota' },
] as const;
export type VisaoPainel = (typeof VISOES_PAINEL)[number]['id'];

export function lerVisao(valor: string | undefined): VisaoPainel {
  return VISOES_PAINEL.find((v) => v.id === valor)?.id ?? 'operacional';
}

const tom = z.enum(['sucesso', 'atencao', 'critico', 'info', 'neutro', 'ia']);

/** Contrato da resposta (snake_case). Os blocos extras dependem da visão. */
export const painelVisaoRespostaSchema = z.object({
  visao: z.enum(['operacional', 'estrategica', 'diretoria']),
  periodo: z.string(),
  atualizado_em: z.string(),
  kpis: z.array(
    z.object({ id: z.string(), rotulo: z.string(), valor: z.string(), detalhe: z.string(), tom }),
  ),
  desvios: z
    .array(
      z.object({
        placa: z.string(),
        filial: z.string(),
        tipo: z.string(),
        desvio_pct: z.number(),
        texto: z.string(),
        href: z.string(),
      }),
    )
    .default([]),
  empresas: z
    .array(
      z.object({
        empresa: z.string(),
        filiais: z.number().int(),
        veiculos: z.number().int(),
        custo_mes: z.number(),
        nota_frota: z.number().int(),
      }),
    )
    .default([]),
  simulado: z.literal(true),
});
export type PainelVisaoResposta = z.input<typeof painelVisaoRespostaSchema>;

export interface KpiVisao {
  id: string;
  rotulo: string;
  valor: string;
  detalhe: string;
  tom: Tom;
}

export interface PainelVisao {
  visao: VisaoPainel;
  periodo: string;
  atualizadoEm: string;
  kpis: KpiVisao[];
  desvios: {
    placa: string;
    filial: string;
    tipo: string;
    desvioPct: number;
    texto: string;
    href: string;
  }[];
  empresas: {
    empresa: string;
    filiais: number;
    veiculos: number;
    custoMes: number;
    notaFrota: number;
  }[];
  simulado: true;
}

export function lerPainelVisao(resposta: unknown): PainelVisao {
  const r = painelVisaoRespostaSchema.parse(resposta);
  return {
    visao: r.visao,
    periodo: r.periodo,
    atualizadoEm: r.atualizado_em,
    kpis: r.kpis,
    desvios: r.desvios.map(({ desvio_pct, ...d }) => ({ ...d, desvioPct: desvio_pct })),
    empresas: r.empresas.map(({ custo_mes, nota_frota, ...e }) => ({
      ...e,
      custoMes: custo_mes,
      notaFrota: nota_frota,
    })),
    simulado: true,
  };
}

const moeda = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');

/** Resposta SIMULADA da API para a visão pedida. */
export async function respostaPainelVisao(visao: VisaoPainel): Promise<PainelVisaoResposta> {
  const base = {
    visao,
    periodo: '2026-11',
    atualizado_em: '2026-11-28T14:05:00-04:00',
    simulado: true as const,
  };

  if (visao === 'operacional') {
    const [chamados, veiculos] = await Promise.all([listarChamados(), listarVeiculos()]);
    const abertos = chamados.filter((c) => c.coluna !== 'resolvido');
    const noPrazo = abertos.filter((c) => c.slaRestante >= 0).length;
    const bloqueados = veiculos.filter((v) => v.situacao === 'bloqueado').length;
    return {
      ...base,
      kpis: [
        {
          id: 'excecoes',
          rotulo: 'Exceções do dia',
          valor: '4',
          detalhe: '2 pedem ação até 18:00',
          tom: 'atencao',
        },
        {
          id: 'checklists_atrasados',
          rotulo: 'Checklists atrasados',
          valor: '21',
          detalhe: 'de 130 · 6 há mais de 3 dias',
          tom: 'critico',
        },
        {
          id: 'chamados_abertos',
          rotulo: 'Chamados abertos',
          valor: String(abertos.length),
          detalhe: `${noPrazo} no prazo · ${abertos.length - noPrazo} estourados`,
          tom: abertos.length - noPrazo > 0 ? 'atencao' : 'sucesso',
        },
        {
          id: 'bloqueios',
          rotulo: 'Bloqueados no Prime',
          valor: String(bloqueados),
          detalhe: '1 com liberação de emergência',
          tom: 'critico',
        },
      ],
    };
  }

  if (visao === 'estrategica') {
    const [conc, orc] = await Promise.all([obterConciliacao(), obterOrcadoRealizado('mes')]);
    const geral = orc.total.geral;
    return {
      ...base,
      kpis: [
        {
          id: 'consumo',
          rotulo: 'Consumo médio',
          valor: '9,4 km/L',
          detalhe: '↓ 0,2 km/L vs. outubro',
          tom: 'atencao',
        },
        {
          id: 'custo_km',
          rotulo: 'Custo por km',
          valor: 'R$ 1,84',
          detalhe: '↓ R$ 0,03 vs. outubro',
          tom: 'sucesso',
        },
        {
          id: 'orcado_realizado',
          rotulo: 'Orçado × realizado',
          valor: `${Math.round(geral.pctMeta * 100)}%`,
          detalhe: `${moeda(geral.realizado)} de ${moeda(geral.previsto)} previstos`,
          tom: geral.tom,
        },
        {
          id: 'desvios',
          rotulo: 'Veículos com desvio de km',
          valor: String(conc.resumo.veiculosComDesvio),
          detalhe: `acima de ${conc.toleranciaPct}% entre as fontes`,
          tom: 'critico',
        },
      ],
      desvios: conc.linhas
        .filter((l) => l.resultado.status === 'divergente')
        .slice(0, 4)
        .map((l) => ({
          placa: l.placa,
          filial: l.filial,
          tipo:
            l.kmOs === null || l.kmPrime - l.kmRastreador > l.kmRastreador - l.kmOs
              ? 'Abastecido × rastreado'
              : 'Km sem OS',
          desvio_pct: l.maiorDesvioPct,
          texto: l.explicacao,
          href: `/conciliacao?placa=${l.placa}`,
        })),
    };
  }

  const [nota, filiais, veiculos, orc] = await Promise.all([
    obterNotaFrota(),
    listarFiliais(),
    listarVeiculos(),
    obterOrcadoRealizado('mes'),
  ]);
  const totalVeiculos = veiculos.length;
  const custoTotal = orc.total.geral.realizado;
  return {
    ...base,
    kpis: [
      {
        id: 'custo_mes',
        rotulo: 'Custo da frota no mês',
        valor: moeda(custoTotal),
        detalhe: `${Math.round(orc.total.geral.pctMeta * 100)}% do orçado`,
        tom: orc.total.geral.tom,
      },
      {
        id: 'nota_frota',
        rotulo: 'Nota da Frota do grupo',
        valor: String(nota.mediaGrupo),
        detalhe: `média de ${nota.ranking.length} filiais`,
        tom: nota.mediaGrupo >= 85 ? 'sucesso' : nota.mediaGrupo >= 70 ? 'atencao' : 'critico',
      },
      {
        id: 'checklists',
        rotulo: 'Checklists em dia',
        valor: '84%',
        detalhe: '↑ 31 pp vs. papel',
        tom: 'sucesso',
      },
      {
        id: 'na_mesa',
        rotulo: 'Dinheiro na mesa',
        valor: 'R$ 17.110,40',
        detalhe: 'a recuperar ou poupar em novembro',
        tom: 'info',
      },
    ],
    empresas: EMPRESAS_GRUPO.map((e) => {
      const fs = filiais.filter((f) => f.empresa === e.id);
      const vs = veiculos.filter((v) => v.empresa === e.id).length;
      const notas = nota.ranking.filter((n) => n.empresa === e.id);
      return {
        empresa: e.nome,
        filiais: fs.length,
        veiculos: vs,
        custo_mes: Math.round((custoTotal * vs) / (totalVeiculos || 1)),
        nota_frota: Math.round(notas.reduce((s, n) => s + n.nota, 0) / (notas.length || 1)),
      };
    }),
  };
}

/** GET /painel?visao=. */
export async function obterPainelVisao(visao: VisaoPainel): Promise<PainelVisao> {
  return lerPainelVisao(await respostaPainelVisao(visao));
}
