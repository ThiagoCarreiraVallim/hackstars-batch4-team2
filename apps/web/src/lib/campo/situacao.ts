// Situação do checklist semanal do veículo (contrato C2) e os textos do aviso do Início
// (protótipo v14: comunicação progressiva em 5 estados). Lê GET /checklists/semana; se a rota
// não responder (404), calcula com a regra de @frota/domain a partir do último checklist.
import { situacaoChecklistSemanal, type ChecklistSemanaStatus } from '@frota/domain';
import type { CampoApi, SemanaCampo, VeiculoCampo } from './api';

export type StatusChecklist = ChecklistSemanaStatus;

/** Bloqueado ou em aprovação: Postos, Chamados e Cadastro ficam travados. */
export function travaApp(status: StatusChecklist | null | undefined): boolean {
  return status === 'bloqueado' || status === 'em_aprovacao';
}

export async function obterSituacao(
  api: Pick<CampoApi, 'semana' | 'checklists'>,
  veiculo: Pick<VeiculoCampo, 'id' | 'placa' | 'modelo'>,
  agora: Date,
): Promise<SemanaCampo> {
  const lista = await api.semana(veiculo.id);
  const item = lista?.find((s) => s.veiculoId === veiculo.id);
  if (item) return item;
  // TODO(C2): sem a linha do C2, calcula com a regra do domínio a partir do último checklist
  const [ultimo] = await api.checklists(veiculo.id, 1);
  const s = situacaoChecklistSemanal({
    entreguesEm: ultimo ? [ultimo.realizadoEm] : [],
    agora,
  });
  return {
    veiculoId: veiculo.id,
    placa: veiculo.placa,
    modelo: veiculo.modelo,
    departamento: null,
    usuarios: [],
    status: s.status,
    prazo: s.prazo,
    ultimoChecklistEm: s.ultimoEm ?? null,
    aprovacaoAte: s.aprovacaoAte ?? null,
    recusa: null,
  };
}

export type TomBadge = 'ok' | 'info' | 'atencao' | 'critico' | 'neutro';

/** Rótulos do protótipo (STN) para o Badge da situação. */
export const BADGE_SITUACAO: Record<StatusChecklist, { rotulo: string; tom: TomBadge }> = {
  entregue: { rotulo: 'Entregue', tom: 'ok' },
  pendente: { rotulo: 'Pendente', tom: 'info' },
  vence_24h: { rotulo: 'Vence em menos de 24 h', tom: 'atencao' },
  bloqueado: { rotulo: 'Bloqueado', tom: 'critico' },
  em_aprovacao: { rotulo: 'Em aprovação', tom: 'atencao' },
};

export interface AvisoChecklist {
  icone: string;
  titulo: string;
  texto: string;
  /** Classes da borda esquerda e do título: as cores exatas do protótipo v14 (issue #55). */
  cor: string;
}

/** Textos e cores exatos do protótipo v14 (os mesmos do WhatsApp, #73). */
export const AVISO_CHECKLIST: Record<StatusChecklist, AvisoChecklist> = {
  entregue: {
    icone: '✅',
    titulo: 'Tudo em dia!',
    texto: 'Parabéns! Seu checklist está atualizado.',
    cor: 'border-l-[#14866D] [&_[data-titulo]]:text-[#14866D]',
  },
  pendente: {
    icone: '🕘',
    titulo: 'Lembrete amigável',
    texto: 'Seu checklist semanal está disponível. Reserve alguns segundos para atualizá-lo.',
    cor: 'border-l-[#2563EB] [&_[data-titulo]]:text-[#2563EB]',
  },
  vence_24h: {
    icone: '⚠',
    titulo: 'Prazo próximo',
    texto: 'Atualize seu checklist até as 17h para evitar interrupções no abastecimento.',
    cor: 'border-l-[#D97706] [&_[data-titulo]]:text-[#D97706]',
  },
  em_aprovacao: {
    icone: '⏳',
    titulo: 'Quase lá',
    texto: 'Checklist recebido. A liberação acontece em até 10 minutos.',
    cor: 'border-l-[#D97706] [&_[data-titulo]]:text-[#D97706]',
  },
  bloqueado: {
    icone: '🔒',
    titulo: 'Regularização necessária',
    texto:
      'Abastecimento temporariamente indisponível. Regularize seu checklist ou solicite suporte ao gestor.',
    cor: 'border-l-[#DC2626] [&_[data-titulo]]:text-[#DC2626]',
  },
};

const HORA = 3_600_000;
const DIA = 24 * HORA;

/** "2 dias e 3 h", "1 dia e 0 h", "5 h", "menos de 1 h"; null quando o prazo já passou. */
export function textoFalta(prazo: Date, agora: Date): string | null {
  const ms = prazo.getTime() - agora.getTime();
  if (ms <= 0) return null;
  const dias = Math.floor(ms / DIA);
  const horas = Math.floor((ms % DIA) / HORA);
  if (dias === 0) return horas === 0 ? 'menos de 1 h' : `${horas} h`;
  return `${dias} ${dias === 1 ? 'dia' : 'dias'} e ${horas} h`;
}

/** Primeiros nomes, sem repetir: "Ana Souza", "João Lima" → "Ana, João". */
export function primeirosNomes(usuarios: { nome: string }[]): string {
  return [...new Set(usuarios.map((u) => u.nome.trim().split(/\s+/)[0]!).filter(Boolean))].join(
    ', ',
  );
}

/** Frase "O checklist é do veículo..." só com 2+ condutores no veículo. */
export function textoCondutoresDoVeiculo(usuarios: { nome: string }[]): string | null {
  if (usuarios.length < 2) return null;
  return `O checklist é do veículo. Qualquer um destes pode fazer: ${primeirosNomes(usuarios)}.`;
}

export const PRAZO_SEMANAL = {
  titulo: 'Prazo semanal do checklist:',
  texto: 'Todas as sextas-feiras, até as 17:00',
  nota:
    'Mantenha seu checklist em dia e garanta a continuidade da autorização de abastecimento. ' +
    'Após o prazo semanal, o abastecimento será temporariamente bloqueado até a regularização.',
};
