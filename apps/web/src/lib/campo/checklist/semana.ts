// Situação do checklist semanal (contrato C2) para a tela do /campo/checklist. Lê
// `GET /checklists/semana?veiculo_id=`; enquanto a rota não existir (404), calcula aqui com
// uma cópia da regra (prazo sexta 17:00 America/Cuiaba, semana a partir de segunda 00:00).
import { z } from 'zod';

export const FUSO = 'America/Cuiaba';

export const STATUS_SEMANA = [
  'pendente',
  'vence_24h',
  'bloqueado',
  'em_aprovacao',
  'entregue',
] as const;
export type StatusSemana = (typeof STATUS_SEMANA)[number];

/** Aditivo ao C2: checklist recusado pela gestão e ainda não refeito (ausente = null). */
export const recusaSemanaSchema = z
  .object({ checklist_id: z.string(), motivo: z.string(), recusado_em: z.coerce.date() })
  .nullish()
  .transform((r) =>
    r ? { checklistId: r.checklist_id, motivo: r.motivo, recusadoEm: r.recusado_em } : null,
  );
export type RecusaSemana = z.output<typeof recusaSemanaSchema>;

/** Pendência "refaça" do condutor: só enquanto a semana não está entregue. */
export function recusaPendente(s: {
  status: string;
  recusa?: RecusaSemana;
}): NonNullable<RecusaSemana> | null {
  return s.recusa && s.status !== 'entregue' ? s.recusa : null;
}

export const TITULO_RECUSA = 'Checklist recusado — refaça';

export const semanaItemSchema = z
  .object({
    veiculo_id: z.string(),
    placa: z.string(),
    modelo: z.string().nullish(),
    departamento: z.string().nullish(),
    usuarios: z.array(z.object({ pessoa_id: z.string(), nome: z.string() })).default([]),
    status: z.enum(STATUS_SEMANA),
    prazo: z.coerce.date(),
    ultimo_checklist_em: z.coerce.date().nullish(),
    aprovacao_ate: z.coerce.date().nullish(),
    recusa: recusaSemanaSchema,
  })
  .transform((s) => ({
    veiculoId: s.veiculo_id,
    placa: s.placa,
    modelo: s.modelo ?? null,
    usuarios: s.usuarios.map((u) => ({ pessoaId: u.pessoa_id, nome: u.nome })),
    status: s.status,
    prazo: s.prazo,
    ultimoChecklistEm: s.ultimo_checklist_em ?? null,
    aprovacaoAte: s.aprovacao_ate ?? null,
    recusa: s.recusa,
  }));
export type SituacaoSemana = z.output<typeof semanaItemSchema>;

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

const partes = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  weekday: 'short',
  hourCycle: 'h23',
});
const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Data/hora de parede em Cuiabá e a diferença para UTC (ms). */
function local(d: Date) {
  const p = Object.fromEntries(partes.formatToParts(d).map((x) => [x.type, x.value]));
  const ano = Number(p.year);
  const mes = Number(p.month);
  const dia = Number(p.day);
  const comoUtc = Date.UTC(ano, mes - 1, dia, Number(p.hour), Number(p.minute), Number(p.second));
  const segundosUtc = Math.floor(d.getTime() / 1000) * 1000;
  return { ano, mes, dia, diaSemana: DIAS.indexOf(p.weekday!), offset: comoUtc - segundosUtc };
}

// TODO(C2): remover quando GET /checklists/semana estiver no main
/** Início (segunda 00:00) e prazo (sexta 17:00) da semana de `agora`, no fuso de Cuiabá. */
export function semanaDe(agora: Date): { inicio: Date; prazo: Date } {
  const l = local(agora);
  const desdeSegunda = (l.diaSemana + 6) % 7;
  const inicio = new Date(Date.UTC(l.ano, l.mes - 1, l.dia - desdeSegunda) - l.offset);
  return { inicio, prazo: new Date(inicio.getTime() + 4 * DIA + 17 * HORA) };
}

// TODO(C2): remover quando GET /checklists/semana estiver no main
/** Cópia local da regra do C2 (sem "em aprovação": isso só a API sabe). */
export function situacaoLocal(
  ultimoEm: Date | null,
  agora: Date,
): Pick<SituacaoSemana, 'status' | 'prazo'> {
  const { inicio, prazo } = semanaDe(agora);
  if (ultimoEm && ultimoEm.getTime() >= inicio.getTime()) return { status: 'entregue', prazo };
  if (agora.getTime() > prazo.getTime()) return { status: 'bloqueado', prazo };
  if (prazo.getTime() - agora.getTime() < DIA) return { status: 'vence_24h', prazo };
  return { status: 'pendente', prazo };
}

const fmt = (opcoes: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, ...opcoes });
const fHora = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fDiaMes = fmt({ day: '2-digit', month: '2-digit' });

export const hora = (d: Date) => fHora.format(d);
export const diaMes = (d: Date) => fDiaMes.format(d);
export const diaMesHora = (d: Date) => `${diaMes(d)} ${hora(d)}`;

/** "2d 5h" (longe) ou "5h 12min" (perto). */
export function restante(ms: number, modo: 'dias' | 'horas'): string {
  const t = Math.max(0, ms);
  if (modo === 'dias') {
    const d = Math.floor(t / DIA);
    const h = Math.floor((t % DIA) / HORA);
    return d > 0 ? `${d}d ${h}h` : `${h}h`;
  }
  const h = Math.floor(t / HORA);
  const m = Math.floor((t % HORA) / 60000);
  return `${h}h ${m}min`;
}

export interface TextoSituacao {
  badge: string;
  texto: string;
  extra?: string;
  acao: string | null;
}

/** Textos da tela de entrada por status (tabela da issue #54). */
export function textoSituacao(s: SituacaoSemana, agora: Date): TextoSituacao {
  const falta = s.prazo.getTime() - agora.getTime();
  switch (s.status) {
    case 'pendente':
      return {
        badge: 'Pendente',
        texto: `Entregue até sexta às 17h. Faltam ${restante(falta, 'dias')}.`,
        acao: 'Fazer checklist agora',
      };
    case 'vence_24h':
      return {
        badge: 'Vence em menos de 24 h',
        texto:
          `Entregue até sexta às 17h. Faltam ${restante(falta, 'horas')}. Se não entregar, o ` +
          'veículo é bloqueado automaticamente: abastecimento e aplicativo param, e só o ' +
          'checklist fica liberado.',
        acao: 'Fazer checklist agora',
      };
    case 'bloqueado':
      return {
        badge: 'Veículo bloqueado',
        texto:
          `O checklist da semana não foi entregue até sexta ${diaMes(s.prazo)} ${hora(s.prazo)}. ` +
          'O abastecimento está bloqueado e o aplicativo fica fechado até o checklist ser enviado.',
        extra: 'Leva cerca de 2 minutos. Como está fora do prazo, a liberação leva até 10 minutos.',
        acao: 'Fazer checklist e liberar',
      };
    case 'em_aprovacao': {
      const enviado = s.ultimoChecklistEm ? hora(s.ultimoChecklistEm) : '--:--';
      const ate = s.aprovacaoAte ? hora(s.aprovacaoAte) : '--:--';
      return {
        badge: 'Checklist em aprovação',
        texto:
          `O checklist foi enviado fora do prazo às ${enviado}. A aprovação leva até 10 minutos ` +
          `(até ${ate}). Assim que aprovado, tudo é liberado.`,
        acao: null,
      };
    }
    case 'entregue': {
      const proximo = new Date(s.prazo.getTime() + 7 * DIA);
      const quando = s.ultimoChecklistEm ? diaMesHora(s.ultimoChecklistEm) : '--';
      return {
        badge: 'Entregue',
        texto: `Checklist desta semana entregue em ${quando}. Próximo até sexta às 17h (${diaMes(proximo)}).`,
        acao: 'Fazer outro checklist',
      };
    }
  }
}

export interface FonteSemana {
  /** null = a rota do C2 ainda não existe (404). */
  semana(veiculoId: string): Promise<unknown[] | null>;
  ultimoChecklistEm(veiculoId: string): Promise<Date | null>;
}

/** C2 se existir; senão a cópia local da regra. */
export async function obterSituacaoSemana(
  fonte: FonteSemana,
  veiculo: { id: string; placa: string; modelo: string | null },
  agora = new Date(),
): Promise<SituacaoSemana> {
  const lista = await fonte.semana(veiculo.id);
  if (lista) {
    const item = lista
      .map((x) => semanaItemSchema.parse(x))
      .find((x) => x.veiculoId === veiculo.id);
    if (item) return item;
  }
  // TODO(C2): remover quando GET /checklists/semana estiver no main
  const ultimo = await fonte.ultimoChecklistEm(veiculo.id);
  return {
    veiculoId: veiculo.id,
    placa: veiculo.placa,
    modelo: veiculo.modelo,
    usuarios: [],
    ...situacaoLocal(ultimo, agora),
    ultimoChecklistEm: ultimo,
    aprovacaoAte: null,
    recusa: null,
  };
}
