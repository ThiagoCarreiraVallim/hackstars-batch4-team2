// Tela de conciliação de km (F06): GET /conciliacao (zod, snake_case → camelCase), filtros da
// URL e textos do painel lateral, montados a partir dos desvios que a API calculou com a regra
// de @frota/domain.
import type { Tom } from '@frota/ui';
import { z } from 'zod';
import { lerFiltroGlobal, type FiltroGlobal } from '../filtro-global/estado';
import { ApiError, type IndicadoresApi } from '../metas/api';
import { mesAtualMt, somarMeses } from '../metas/filtros';

const km = z.number().nullable();
const COMPARACOES = [
  'abastecido_x_rastreado',
  'faturado_x_rastreado',
  'abastecido_x_faturado',
] as const;
export type Comparacao = (typeof COMPARACOES)[number];

const aprovacaoSchema = z
  .object({
    km_abastecido: km,
    km_rastreado: km,
    km_faturado: km,
    maior_desvio_pct: km,
    justificativa: z.string(),
    aprovado_por: z.string(),
    aprovado_em: z.string(),
  })
  .transform((a) => ({
    justificativa: a.justificativa,
    aprovadoPor: a.aprovado_por,
    aprovadoEm: new Date(a.aprovado_em),
    maiorDesvioPct: a.maior_desvio_pct,
  }));

export const linhaConciliacaoSchema = z
  .object({
    veiculo_id: z.string(),
    placa: z.string(),
    filial_id: z.string().nullable(),
    filial: z.string().nullable(),
    departamento_id: z.string().nullable(),
    departamento: z.string().nullable(),
    km_abastecido: km,
    km_rastreado: km,
    km_faturado: km,
    km_informado: km,
    ordens_servico: z.number(),
    fontes_rastreador: z.array(z.string()),
    status: z.enum(['ok', 'divergente', 'dados_insuficientes']),
    desvios: z.array(
      z.object({
        comparacao: z.enum(COMPARACOES),
        diferenca_km: z.number(),
        diferenca_pct: z.number(),
        acima_da_tolerancia: z.boolean(),
      }),
    ),
    maior_desvio_pct: km,
    aprovacao: aprovacaoSchema.nullable(),
  })
  .transform((l) => ({
    veiculoId: l.veiculo_id,
    placa: l.placa,
    filialId: l.filial_id,
    filial: l.filial ?? 'Sem filial',
    departamento: l.departamento ?? 'Sem departamento',
    kmAbastecido: l.km_abastecido,
    kmRastreado: l.km_rastreado,
    kmFaturado: l.km_faturado,
    kmInformado: l.km_informado,
    ordensServico: l.ordens_servico,
    fontesRastreador: l.fontes_rastreador,
    status: l.status,
    desvios: l.desvios.map((d) => ({
      comparacao: d.comparacao,
      diferencaKm: d.diferenca_km,
      diferencaPct: d.diferenca_pct,
      acimaDaTolerancia: d.acima_da_tolerancia,
    })),
    maiorDesvioPct: l.maior_desvio_pct,
    aprovacao: l.aprovacao,
  }));
export type LinhaConciliacao = z.output<typeof linhaConciliacaoSchema>;

export const conciliacaoSchema = z
  .object({
    mes: z.string(),
    tolerancia_pct: z.number(),
    resumo: z.object({
      veiculos_com_dados: z.number(),
      veiculos_com_desvio: z.number(),
      aprovados: z.number(),
      km_rastreado: z.number(),
      km_faturado: z.number(),
      km_sem_os: z.number(),
    }),
    fontes: z.array(z.object({ fonte: z.string(), importado_em: z.string().nullable() })),
    linhas: z.array(linhaConciliacaoSchema),
  })
  .transform((c) => ({
    mes: c.mes,
    toleranciaPct: c.tolerancia_pct,
    resumo: {
      veiculosComDados: c.resumo.veiculos_com_dados,
      veiculosComDesvio: c.resumo.veiculos_com_desvio,
      aprovados: c.resumo.aprovados,
      kmRastreado: c.resumo.km_rastreado,
      kmFaturado: c.resumo.km_faturado,
      kmSemOs: c.resumo.km_sem_os,
    },
    fontes: c.fontes.map((f) => ({
      fonte: f.fonte,
      importadoEm: f.importado_em ? new Date(f.importado_em) : null,
    })),
    linhas: c.linhas,
  }));
export type Conciliacao = z.output<typeof conciliacaoSchema>;

export type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface FiltrosConciliacao {
  mes: string;
  /** Padrão: só os desvios acima da tolerância ainda não aprovados. */
  soDesvios: boolean;
  placa?: string;
  /**
   * Filtro global do topo. A API recorta por unidade e setor; empresa ainda não (fica na URL
   * para os links da tela manterem a seleção).
   */
  global?: FiltroGlobal;
}

export function lerFiltros(busca: Busca, agora: Date): FiltrosConciliacao {
  const mes = um(busca.mes);
  return {
    mes: mes && MES.test(mes) ? mes : mesAtualMt(agora),
    soDesvios: um(busca.todos) !== '1',
    placa: um(busca.placa),
    global: lerFiltroGlobal(busca),
  };
}

/** Os últimos `n` meses (o atual primeiro), para o seletor. */
export function mesesRecentes(agora: Date, n = 6): string[] {
  const atual = mesAtualMt(agora);
  return Array.from({ length: n }, (_, i) => somarMeses(atual, -i));
}

export type Carga<T> = ({ ok: true } & T) | { ok: false; erro: string };

export async function carregarConciliacao(
  api: IndicadoresApi,
  f: FiltrosConciliacao,
): Promise<Carga<{ dados: Conciliacao }>> {
  try {
    const consulta = {
      mes: f.mes,
      filial_id: f.global?.filialId,
      departamento_id: f.global?.departamento,
    };
    return { ok: true, dados: await api.get('/conciliacao', conciliacaoSchema, consulta) };
  } catch (e) {
    return {
      ok: false,
      erro: e instanceof ApiError ? e.message : 'Não foi possível carregar a conciliação.',
    };
  }
}

export const pendente = (l: LinhaConciliacao) => l.status === 'divergente' && !l.aprovacao;

export function filtrarConciliacao(linhas: LinhaConciliacao[], soDesvios: boolean) {
  return soDesvios ? linhas.filter(pendente) : linhas;
}

/** Cor do selo "maior desvio": acima de 1,5 × a tolerância crítico; acima dela, atenção. */
export function tomDesvio(pct: number | null, toleranciaPct: number): Tom {
  if (pct === null) return 'neutro';
  return pct > toleranciaPct * 1.5 ? 'critico' : pct > toleranciaPct ? 'atencao' : 'sucesso';
}

export const ROTULO_STATUS: Record<LinhaConciliacao['status'], string> = {
  ok: 'Dentro da tolerância',
  divergente: 'Desvio acima da tolerância',
  dados_insuficientes: 'Dados insuficientes',
};

/** Barras do painel lateral: largura em % do maior valor + 5 % de folga. */
export function barrasConciliacao(l: LinhaConciliacao) {
  const itens = [
    { rotulo: 'Abastecido (Prime, por hodômetro)', km: l.kmAbastecido },
    { rotulo: 'Rastreado (Mobi7/SigaSul)', km: l.kmRastreado },
    { rotulo: 'Faturado em OS de serviço', km: l.kmFaturado },
    { rotulo: 'Hodômetro informado pelo condutor', km: l.kmInformado },
  ];
  const max = Math.max(1, ...itens.map((i) => i.km ?? 0)) * 1.05;
  return itens.map((i) => ({
    ...i,
    largura: i.km === null ? 0 : Math.round((i.km / max) * 100),
  }));
}

const fmt = (n: number) => Math.abs(n).toLocaleString('pt-BR');

/** "O que pode explicar": uma frase por desvio acima da tolerância, a partir dos números. */
export function explicacoes(l: LinhaConciliacao): string[] {
  if (l.status === 'dados_insuficientes') {
    return [
      'Falta uma das fontes para comparar: são precisos dois abastecimentos com km no mês, o rastreador ou uma OS de serviço.',
    ];
  }
  const frases = l.desvios
    .filter((d) => d.acimaDaTolerancia)
    .map((d) => {
      const mais = d.diferencaKm > 0;
      if (d.comparacao === 'abastecido_x_rastreado') {
        return mais
          ? `O hodômetro dos abastecimentos andou ${fmt(d.diferencaKm)} km a mais do que o rastreador. Confira o km digitado no posto e o cartão usado.`
          : `O rastreador registrou ${fmt(d.diferencaKm)} km a mais do que o hodômetro dos abastecimentos. Pode faltar km lançado no Prime.`;
      }
      if (d.comparacao === 'faturado_x_rastreado') {
        return mais
          ? `As OS faturaram ${fmt(d.diferencaKm)} km a mais do que o rastreador registrou. Confira o km lançado nas OS ou falta de sinal do rastreador.`
          : `${fmt(d.diferencaKm)} km rodados sem OS correspondente. Pode ser deslocamento não cobrado do cliente.`;
      }
      return mais
        ? `O hodômetro dos abastecimentos andou ${fmt(d.diferencaKm)} km a mais do que o faturado em OS (sem rastreador no mês).`
        : `As OS faturaram ${fmt(d.diferencaKm)} km a mais do que o hodômetro dos abastecimentos (sem rastreador no mês).`;
    });
  return frases.length ? frases : ['As fontes batem dentro da tolerância.'];
}
