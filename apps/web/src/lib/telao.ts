// Telão da operação (#91): indicadores reais da API, no escopo C4 de quem está logado.
// Cada bloco carrega sozinho: se uma rota falhar, os outros continuam na tela.
//   /painel?visao=operacional  → KPIs e exceções do dia
//   /checklists/semana         → situação do checklist semanal por veículo (C2)
//   /chamados?etapa=           → chamados abertos (C5)
//   /indicadores/gastos        → gasto do mês por categoria (C3)
import { CHECKLIST_SEMANA_STATUS, ETAPAS_CHAMADO } from '@frota/domain';
import { z } from 'zod';
import { ApiError, type IndicadoresApi } from './metas/api';
import { mesAtual, rotuloMesLongo } from './painel/periodo';

/** O telão pede de novo ao servidor a cada minuto. */
export const INTERVALO_TELAO_S = 60;

export type Bloco<T> = { ok: true; dados: T } | { ok: false; erro: string };

const tom = z.enum(['sucesso', 'atencao', 'critico', 'info', 'neutro', 'ia']);
export type TomTelao = z.output<typeof tom>;

const painelSchema = z.object({
  kpis: z.array(z.object({ rotulo: z.string(), valor: z.string(), variacao: z.string(), tom })),
  excecoes: z.array(z.object({ id: z.string(), rotulo: z.string(), tom, texto: z.string() })),
});
export type PainelTelao = z.output<typeof painelSchema>;

const semanaSchema = z.array(
  z.object({ veiculo_id: z.string(), placa: z.string(), status: z.enum(CHECKLIST_SEMANA_STATUS) }),
);

const chamadosSchema = z.array(
  z
    .object({
      id: z.string(),
      protocolo: z.string(),
      placa: z.string().nullable(),
      categoria: z.string(),
      categoria_nome: z.string().nullable(),
      etapa: z.enum(ETAPAS_CHAMADO),
      atrasado: z.boolean(),
      aberto_em: z.coerce.date(),
    })
    .transform((c) => ({
      id: c.id,
      protocolo: c.protocolo,
      placa: c.placa,
      categoria: c.categoria_nome ?? c.categoria,
      etapa: c.etapa,
      atrasado: c.atrasado,
      abertoEm: c.aberto_em,
    })),
);
export type ChamadoTelao = z.output<typeof chamadosSchema>[number];

const gastosSchema = z.object({
  linhas: z.array(
    z.object({
      categoria: z.enum(['combustivel', 'manutencao', 'locacao']).nullable(),
      valor: z.number(),
    }),
  ),
});

export interface ChecklistsTelao {
  total: number;
  porStatus: Record<(typeof CHECKLIST_SEMANA_STATUS)[number], number>;
  /** Placas bloqueadas (ordem alfabética). */
  bloqueados: string[];
}

export interface ChamadosResumoTelao {
  abertos: number;
  atrasados: number;
  /** Os mais recentes primeiro. */
  recentes: ChamadoTelao[];
}

export interface GastosTelao {
  mes: string;
  rotuloMes: string;
  combustivel: number;
  manutencao: number;
  locacao: number;
  total: number;
}

export interface DadosTelao {
  atualizadoEm: Date;
  painel: Bloco<PainelTelao>;
  checklists: Bloco<ChecklistsTelao>;
  chamados: Bloco<ChamadosResumoTelao>;
  gastos: Bloco<GastosTelao>;
}

export function resumirChecklists(linhas: z.output<typeof semanaSchema>): ChecklistsTelao {
  const porStatus = Object.fromEntries(CHECKLIST_SEMANA_STATUS.map((s) => [s, 0])) as Record<
    (typeof CHECKLIST_SEMANA_STATUS)[number],
    number
  >;
  for (const l of linhas) porStatus[l.status] += 1;
  const bloqueados = linhas
    .filter((l) => l.status === 'bloqueado')
    .map((l) => l.placa)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return { total: linhas.length, porStatus, bloqueados };
}

export function resumirChamados(lista: ChamadoTelao[], recentes = 6): ChamadosResumoTelao {
  const ordenados = [...lista].sort((a, b) => b.abertoEm.getTime() - a.abertoEm.getTime());
  return {
    abertos: lista.length,
    atrasados: lista.filter((c) => c.atrasado).length,
    recentes: ordenados.slice(0, recentes),
  };
}

export function resumirGastos(mes: string, linhas: z.output<typeof gastosSchema>['linhas']) {
  const soma = (c: string) =>
    Math.round(linhas.filter((l) => l.categoria === c).reduce((s, l) => s + l.valor, 0) * 100) /
    100;
  const [combustivel, manutencao, locacao] = [
    soma('combustivel'),
    soma('manutencao'),
    soma('locacao'),
  ];
  return {
    mes,
    rotuloMes: rotuloMesLongo(mes),
    combustivel,
    manutencao,
    locacao,
    total: Math.round((combustivel + manutencao + locacao) * 100) / 100,
  } satisfies GastosTelao;
}

const mensagem = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Não foi possível carregar este bloco.';

async function bloco<T>(promessa: Promise<T>): Promise<Bloco<T>> {
  try {
    return { ok: true, dados: await promessa };
  } catch (e) {
    return { ok: false, erro: mensagem(e) };
  }
}

export async function carregarTelao(api: IndicadoresApi, agora: Date): Promise<DadosTelao> {
  const mes = mesAtual(agora);
  const abertos = (etapa: 'novo' | 'em_tratamento') =>
    api.get('/chamados', chamadosSchema, { etapa, limite: '500' });
  const [painel, checklists, chamados, gastos] = await Promise.all([
    bloco(api.get('/painel', painelSchema, { visao: 'operacional' })),
    bloco(api.get('/checklists/semana', semanaSchema).then(resumirChecklists)),
    bloco(
      Promise.all([abertos('novo'), abertos('em_tratamento')]).then(([a, b]) =>
        resumirChamados([...a, ...b]),
      ),
    ),
    bloco(
      api
        .get('/indicadores/gastos', gastosSchema, { de: mes, ate: mes, agrupar: 'categoria' })
        .then((g) => resumirGastos(mes, g.linhas)),
    ),
  ]);
  return { atualizadoEm: agora, painel, checklists, chamados, gastos };
}
