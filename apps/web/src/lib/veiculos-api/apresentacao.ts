// Regras de tela da lista e da ficha do veículo (gVeics/gFicha do protótipo v14): rótulos e
// tons dos selos, KPIs, chips por departamento, paginação e textos de revisão. Puro e testado.
import { formatarKm } from '../formatar';
import type { LinhaSemana, Revisao, StatusC2, VeiculoGestao } from './api';

/** Variante do `Badge` de @frota/ui. */
export type Tom = 'ok' | 'atencao' | 'critico' | 'info' | 'neutro';

export const POR_PAGINA = 25;

export const ROTULO_FROTA: Record<VeiculoGestao['frota'], string> = {
  propria: 'Próprio',
  locada: 'Locado',
};

export const SELO_C2: Record<StatusC2, { rotulo: string; tom: Tom }> = {
  entregue: { rotulo: 'Entregue', tom: 'ok' },
  pendente: { rotulo: 'Pendente', tom: 'info' },
  vence_24h: { rotulo: 'Vence em 24 h', tom: 'atencao' },
  em_aprovacao: { rotulo: 'Em aprovação', tom: 'atencao' },
  bloqueado: { rotulo: 'Bloqueado', tom: 'critico' },
};

export const SELO_CRLV: Record<VeiculoGestao['crlv']['situacao'], { rotulo: string; tom: Tom }> = {
  liberado: { rotulo: 'Liberado', tom: 'ok' },
  nao_liberado: { rotulo: 'Não liberado', tom: 'atencao' },
  sem_documento: { rotulo: 'Sem documento', tom: 'neutro' },
};

export const SELO_VENCIMENTO_CRLV: Record<
  VeiculoGestao['crlv']['situacaoVencimento'],
  { rotulo: string; tom: Tom }
> = {
  em_dia: { rotulo: 'Em dia', tom: 'ok' },
  vence_em_breve: { rotulo: 'Vence em breve', tom: 'atencao' },
  vencido: { rotulo: 'Vencido', tom: 'critico' },
  sem_documento: { rotulo: 'Sem documento', tom: 'neutro' },
};

/** "em ~12 dias" com km/dia; sem km/dia, só o km alvo ("20.000 km"). */
export function textoRevisao(r: Revisao): string {
  if (r.dias === null) return formatarKm(r.kmAlvo);
  if (r.dias === 0) return 'agora';
  return `em ~${r.dias} dia${r.dias === 1 ? '' : 's'}`;
}

/** Rodapé do KPI da ficha: "em cerca de 15 dias" ou "faltam 1.760 km". */
export function prazoRevisao(r: Revisao): string {
  if (r.dias === null) return `faltam ${formatarKm(r.faltaKm)}`;
  if (r.dias === 0) return 'já no km da revisão';
  return `em cerca de ${r.dias} dia${r.dias === 1 ? '' : 's'}`;
}

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Prazo do C2 no fuso de Cuiabá: "até sex 17h". */
export function textoPrazoC2(prazo: Date): string {
  const local = new Date(prazo.getTime() - 4 * 60 * 60 * 1000);
  const minutos = local.getUTCMinutes();
  const hora = `${local.getUTCHours()}h${minutos ? String(minutos).padStart(2, '0') : ''}`;
  return `até ${DIAS_SEMANA[local.getUTCDay()]} ${hora}`;
}

export interface KpisVeiculos {
  total: number;
  proprios: number;
  locados: number;
  checklistEmDia: number;
  /** 0 a 1; null sem veículo. */
  percentualChecklist: number | null;
  bloqueados: number;
  emprestados: number;
  semCrlv: number;
}

/** KPIs do topo da lista (seguem o filtro de departamento). */
export function kpisVeiculos(
  lista: readonly VeiculoGestao[],
  semana: ReadonlyMap<string, LinhaSemana>,
): KpisVeiculos {
  const emDia = lista.filter((v) => semana.get(v.id)?.status === 'entregue').length;
  return {
    total: lista.length,
    proprios: lista.filter((v) => v.frota === 'propria').length,
    locados: lista.filter((v) => v.frota === 'locada').length,
    checklistEmDia: emDia,
    percentualChecklist: lista.length ? emDia / lista.length : null,
    bloqueados: lista.filter(
      (v) => v.cartaoStatus === 'bloqueado' || semana.get(v.id)?.status === 'bloqueado',
    ).length,
    emprestados: lista.filter((v) => v.vinculo === 'emprestado').length,
    semCrlv: lista.filter((v) => v.crlv.situacao === 'sem_documento').length,
  };
}

export interface ChipDepartamento {
  /** '' = Todos. */
  id: string;
  rotulo: string;
  total: number;
}

/** "Todos · N" + um chip por departamento que tem veículo na lista, com a contagem. */
export function chipsDepartamento(
  lista: readonly VeiculoGestao[],
  departamentos: readonly { id: string; nome: string }[],
): ChipDepartamento[] {
  const contagem = new Map<string, number>();
  for (const v of lista) {
    if (v.departamento) contagem.set(v.departamento.id, (contagem.get(v.departamento.id) ?? 0) + 1);
  }
  const nomes = new Map(departamentos.map((d) => [d.id, d.nome]));
  for (const v of lista) if (v.departamento) nomes.set(v.departamento.id, v.departamento.nome);
  const chips = [...contagem.entries()]
    .map(([id, total]) => ({ id, rotulo: nomes.get(id) ?? 'Departamento', total }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
  return [{ id: '', rotulo: 'Todos', total: lista.length }, ...chips];
}

export function filtrarDepartamento(
  lista: readonly VeiculoGestao[],
  departamentoId: string | undefined,
): VeiculoGestao[] {
  return departamentoId ? lista.filter((v) => v.departamento?.id === departamentoId) : [...lista];
}

export interface Pagina<T> {
  itens: T[];
  pagina: number;
  paginas: number;
  total: number;
}

export function paginar<T>(lista: readonly T[], pagina: number, porPagina = POR_PAGINA): Pagina<T> {
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const atual = Math.min(Math.max(1, Math.trunc(pagina) || 1), paginas);
  return {
    itens: lista.slice((atual - 1) * porPagina, atual * porPagina),
    pagina: atual,
    paginas,
    total: lista.length,
  };
}

/** Nomes dos condutores separados por vírgula (o principal primeiro); null = sem condutor. */
export function nomesCondutores(v: VeiculoGestao): string | null {
  if (v.condutores.length === 0) return null;
  return [...v.condutores]
    .sort((a, b) => Number(b.principal) - Number(a.principal))
    .map((c) => c.nome)
    .join(', ');
}

/** Monta a URL da lista preservando os filtros. */
export function urlLista(
  atual: Record<string, string | undefined>,
  mudar: Record<string, string | undefined>,
): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...atual, ...mudar })) if (v) q.set(k, v);
  const texto = q.toString();
  return texto ? `/veiculos?${texto}` : '/veiculos';
}
