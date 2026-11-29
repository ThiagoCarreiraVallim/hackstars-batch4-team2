// F01 (#45): empréstimo de veículo entre departamentos. Máquina de estados, validação do
// pedido e do checklist de saída/devolução e a comparação entre os dois checklists.
// Puro: o tempo entra como parâmetro.
import type { EmprestimoSituacao, NivelCombustivel } from '../schemas';

export const EMPRESTIMO_ACOES = [
  'solicitar',
  'autorizar',
  'recusar',
  'designar_saida',
  'checklist_saida',
  'pedir_devolucao',
  'checklist_devolucao',
  'cancelar',
] as const;
export type EmprestimoAcao = (typeof EMPRESTIMO_ACOES)[number];

/** Situações em que o veículo está "preso" ao empréstimo (um ativo por veículo). */
export const EMPRESTIMO_SITUACOES_ATIVAS = [
  'solicitado',
  'saida_pendente',
  'emprestado',
  'devolucao_pendente',
] as const satisfies readonly EmprestimoSituacao[];

/** Prazo do empréstimo, escolhido no pedido (cliente, 29/11). */
export const EMPRESTIMO_DIAS_MIN = 1;
export const EMPRESTIMO_DIAS_MAX = 365;

const DIA_MS = 24 * 60 * 60 * 1000;

/** Transição recusada: a mensagem vai direto para a pessoa. */
export class TransicaoEmprestimoInvalida extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransicaoEmprestimoInvalida';
  }
}

interface Transicao {
  de: readonly (EmprestimoSituacao | null)[];
  para: EmprestimoSituacao;
  erro: string;
}

const TRANSICOES: Record<EmprestimoAcao, Transicao> = {
  solicitar: { de: [null], para: 'solicitado', erro: 'Este empréstimo já foi pedido.' },
  autorizar: {
    de: ['solicitado'],
    para: 'saida_pendente',
    erro: 'Este empréstimo não está aguardando autorização.',
  },
  recusar: {
    de: ['solicitado'],
    para: 'recusado',
    erro: 'Este empréstimo não está aguardando autorização.',
  },
  designar_saida: {
    de: ['saida_pendente'],
    para: 'saida_pendente',
    erro: 'Este empréstimo não está aguardando o checklist de saída.',
  },
  checklist_saida: {
    de: ['saida_pendente'],
    para: 'emprestado',
    erro: 'Este empréstimo não está aguardando o checklist de saída.',
  },
  pedir_devolucao: {
    de: ['emprestado'],
    para: 'devolucao_pendente',
    erro: 'Este veículo não está emprestado agora.',
  },
  checklist_devolucao: {
    de: ['devolucao_pendente'],
    para: 'devolvido',
    erro: 'Este empréstimo não está aguardando o checklist de devolução.',
  },
  cancelar: {
    de: ['solicitado', 'saida_pendente'],
    para: 'cancelado',
    erro: 'Só dá para cancelar antes da saída do veículo.',
  },
};

/** Situação depois da ação. `null` = empréstimo ainda não existe. Inválida lança erro. */
export function proximaSituacao(
  situacao: EmprestimoSituacao | null,
  acao: EmprestimoAcao,
): EmprestimoSituacao {
  const t = TRANSICOES[acao];
  if (!t.de.includes(situacao)) throw new TransicaoEmprestimoInvalida(t.erro);
  return t.para;
}

/** A ação é válida a partir da situação (sem lançar erro). */
export function acaoValida(situacao: EmprestimoSituacao | null, acao: EmprestimoAcao): boolean {
  return TRANSICOES[acao].de.includes(situacao);
}

export function emprestimoAtivo(situacao: EmprestimoSituacao): boolean {
  return (EMPRESTIMO_SITUACOES_ATIVAS as readonly EmprestimoSituacao[]).includes(situacao);
}

/** Código exibido: EMP-0001. */
export function codigoEmprestimo(numero: number): string {
  return `EMP-${String(numero).padStart(4, '0')}`;
}

/** Devolução prevista: a saída mais o prazo em dias. */
export function devolucaoPrevista(saidaEm: Date, dias: number): Date {
  return new Date(saidaEm.getTime() + dias * DIA_MS);
}

export interface PedidoEmprestimo {
  /** Veículo escolhido (null = não escolheu ou não existe). */
  veiculo: { departamentoId: string | null; filialId?: string | null } | null;
  /** O veículo já tem empréstimo em andamento. */
  emprestimoAtivo: boolean;
  /** Checklist semanal vencido ou cartão bloqueado (C2). */
  bloqueado: boolean;
  paraDepartamentoId: string | null | undefined;
  /** Filial de quem pede: setor = filial + departamento (sem ela, compara só o departamento). */
  paraFilialId?: string | null;
  condutorId: string | null | undefined;
  dias: number | null | undefined;
  motivo: string | null | undefined;
}

/** O veículo já é do setor de destino (mesmo departamento na mesma filial). */
function mesmoSetor(p: PedidoEmprestimo): boolean {
  const v = p.veiculo;
  if (!v || !p.paraDepartamentoId || v.departamentoId !== p.paraDepartamentoId) return false;
  return !p.paraFilialId || !v.filialId || v.filialId === p.paraFilialId;
}

/** Erros do pedido, na ordem do formulário. Lista vazia = pedido válido. */
export function validarPedido(p: PedidoEmprestimo): string[] {
  const erros: string[] = [];
  if (!p.veiculo) erros.push('Escolha o veículo.');
  else {
    if (p.emprestimoAtivo) erros.push('Este veículo já está em empréstimo.');
    if (p.bloqueado)
      erros.push('Veículo bloqueado: o setor dono precisa fazer o checklist semanal antes.');
    if (mesmoSetor(p)) erros.push('O veículo já é do seu departamento.');
  }
  if (!p.condutorId) erros.push('Escolha quem da sua equipe vai usar.');
  if (
    p.dias == null ||
    !Number.isInteger(p.dias) ||
    p.dias < EMPRESTIMO_DIAS_MIN ||
    p.dias > EMPRESTIMO_DIAS_MAX
  )
    erros.push(`Informe de ${EMPRESTIMO_DIAS_MIN} a ${EMPRESTIMO_DIAS_MAX} dias.`);
  if (!p.motivo?.trim()) erros.push('Informe o motivo.');
  return erros;
}

export type SimNao = 'sim' | 'nao';

export interface PerguntaEmprestimo {
  codigo: string;
  rotulo: string;
  /** Resposta que indica problema (ex.: "Pneus em bom estado?" → nao). */
  problemaQuando: SimNao;
}

export interface RespostaEmprestimo {
  item: string;
  valor: SimNao;
}

/** Rótulos das perguntas respondidas com a "resposta de problema". */
export function problemasDoChecklist(
  perguntas: readonly PerguntaEmprestimo[],
  respostas: readonly RespostaEmprestimo[],
): string[] {
  return perguntas
    .filter((p) => respostas.find((r) => r.item === p.codigo)?.valor === p.problemaQuando)
    .map((p) => p.rotulo);
}

/** 12345 → "12.345" (sem depender do ICU do runtime). */
export function formatarKm(km: number): string {
  return String(Math.trunc(km)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export interface ChecklistEmprestimoInformado {
  fotosExigidas: readonly { posicao: string; rotulo: string }[];
  /** Posições das fotos enviadas. */
  fotosEnviadas: readonly string[];
  km: number | null | undefined;
  /** Saída: km atual do veículo. Devolução: km da saída. */
  kmMinimo: number;
  nivelCombustivel: NivelCombustivel | null | undefined;
  perguntas: readonly PerguntaEmprestimo[];
  respostas: readonly RespostaEmprestimo[];
}

/** Erros do checklist de saída/devolução. Lista vazia = pode gravar. */
export function validarChecklistEmprestimo(c: ChecklistEmprestimoInformado): string[] {
  const erros: string[] = [];
  for (const f of c.fotosExigidas)
    if (!c.fotosEnviadas.includes(f.posicao)) erros.push(`Falta a foto: ${f.rotulo}.`);
  if (c.km == null) erros.push('Informe o hodômetro.');
  else if (c.km < c.kmMinimo)
    erros.push(`O hodômetro não pode ser menor que ${formatarKm(c.kmMinimo)} km.`);
  if (!c.nivelCombustivel) erros.push('Informe o nível de combustível.');
  for (const p of c.perguntas)
    if (!c.respostas.some((r) => r.item === p.codigo)) erros.push(`Responda: ${p.rotulo}`);
  return erros;
}

export interface LadoChecklist {
  km: number;
  nivelCombustivel: NivelCombustivel;
  problemas: readonly string[];
}

export interface DiferencaSaidaDevolucao {
  kmRodados: number;
  /** "C → 1/2" */
  combustivel: string;
  /** Na devolução e não na saída. */
  problemasNovos: string[];
}

export function diferencaSaidaDevolucao(
  saida: LadoChecklist,
  devolucao: LadoChecklist,
): DiferencaSaidaDevolucao {
  return {
    kmRodados: Math.max(0, devolucao.km - saida.km),
    combustivel: `${saida.nivelCombustivel} → ${devolucao.nivelCombustivel}`,
    problemasNovos: devolucao.problemas.filter((p) => !saida.problemas.includes(p)),
  };
}
