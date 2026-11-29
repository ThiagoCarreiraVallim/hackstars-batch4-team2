// Regras de tela do empréstimo (F01, #45): visão por papel, cascata filial → setor → veículo
// do protótipo v14, badges, ações por linha e o texto da diferença saída × devolução. Puro.
import { podeFuncao, type Role } from '@frota/auth';
import {
  EMPRESTIMO_DIAS_MAX,
  EMPRESTIMO_DIAS_MIN,
  EMPRESTIMO_SITUACAO_ROTULOS,
  validarPedido,
  type EmprestimoSituacao,
} from '@frota/domain';
import { z } from 'zod';
import type { Detalhe, Emprestimo, PessoaEquipe, VeiculoDisponivel } from './api';

/** Empréstimos: gestor de departamento e gestor de frota (a diretoria não entra, #127). */
export const PAPEIS_EMPRESTIMOS: readonly Role[] = ['gestor_filial', 'gestao_frota'];

export interface Visao {
  /** Gestor de departamento (nos setores dele) e gestor de frota: pedem. */
  pede: boolean;
  /** Gestor de Frota: autoriza e recusa. */
  autoriza: boolean;
  /** Pode ver a tela. */
  ve: boolean;
}

export function visaoDaSessao(papeis: readonly string[]): Visao {
  const tem = (p: Role) => papeis.includes(p);
  return {
    pede: podeFuncao(papeis, 'pedir_emprestimo'),
    autoriza: podeFuncao(papeis, 'autorizar_emprestimo'),
    ve: PAPEIS_EMPRESTIMOS.some(tem),
  };
}

export type VarianteBadge = 'atencao' | 'critico' | 'info' | 'ok' | 'neutro';

export function badgeDaSituacao(s: EmprestimoSituacao): {
  variante: VarianteBadge;
  rotulo: string;
} {
  const variante: Record<EmprestimoSituacao, VarianteBadge> = {
    solicitado: 'atencao',
    recusado: 'critico',
    saida_pendente: 'info',
    devolucao_pendente: 'info',
    emprestado: 'ok',
    devolvido: 'ok',
    cancelado: 'neutro',
  };
  return { variante: variante[s], rotulo: EMPRESTIMO_SITUACAO_ROTULOS[s] };
}

export const contagem = (n: number) => `${n} ${n === 1 ? 'veículo' : 'veículos'}`;

export interface Opcao {
  valor: string;
  rotulo: string;
}

export const TODOS_SETORES = 'todos';

/** "Lucas do Rio Verde · 4 veículos", em ordem alfabética. */
export function opcoesFilial(veiculos: VeiculoDisponivel[]): Opcao[] {
  const porFilial = new Map<string, { nome: string; n: number }>();
  for (const v of veiculos) {
    const f = porFilial.get(v.filial.id) ?? { nome: v.filial.nome, n: 0 };
    f.n++;
    porFilial.set(v.filial.id, f);
  }
  return [...porFilial]
    .sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'))
    .map(([valor, f]) => ({ valor, rotulo: `${f.nome} · ${contagem(f.n)}` }));
}

/** "Todos os setores · N veículos" e cada setor da filial com a contagem. */
export function opcoesSetor(veiculos: VeiculoDisponivel[], filialId: string | null): Opcao[] {
  if (!filialId) return [];
  const daFilial = veiculos.filter((v) => v.filial.id === filialId);
  const porSetor = new Map<string, { nome: string; n: number }>();
  for (const v of daFilial) {
    const s = porSetor.get(v.departamento.id) ?? { nome: v.departamento.nome, n: 0 };
    s.n++;
    porSetor.set(v.departamento.id, s);
  }
  return [
    { valor: TODOS_SETORES, rotulo: `Todos os setores · ${contagem(daFilial.length)}` },
    ...[...porSetor]
      .sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'))
      .map(([valor, s]) => ({ valor, rotulo: `${s.nome} · ${contagem(s.n)}` })),
  ];
}

export function veiculosDaCascata(
  veiculos: VeiculoDisponivel[],
  filialId: string | null,
  setorId: string | null,
): VeiculoDisponivel[] {
  if (!filialId) return [];
  return veiculos.filter(
    (v) =>
      v.filial.id === filialId &&
      (!setorId || setorId === TODOS_SETORES || v.departamento.id === setorId),
  );
}

/** "placa · modelo · departamento" (+ " · bloqueado"). */
export function rotuloVeiculo(v: VeiculoDisponivel): string {
  return `${v.placa} · ${v.modelo} · ${v.departamento.nome}${v.bloqueado ? ' · bloqueado' : ''}`;
}

export interface CamposPedido {
  veiculoId: string | null;
  paraDepartamentoId: string | null;
  condutorId: string | null;
  dias: string;
  motivo: string;
}

/** Mesmas mensagens da API (validarPedido do domínio), antes de enviar. */
export function errosDoPedido(
  c: CamposPedido,
  veiculos: VeiculoDisponivel[],
  equipe: PessoaEquipe[],
): string[] {
  const veiculo = veiculos.find((v) => v.id === c.veiculoId) ?? null;
  const dias = c.dias.trim() === '' ? null : Number(c.dias);
  const erros = validarPedido({
    veiculo: veiculo ? { departamentoId: veiculo.departamento.id } : null,
    emprestimoAtivo: false,
    bloqueado: veiculo?.bloqueado ?? false,
    paraDepartamentoId: c.paraDepartamentoId,
    condutorId: equipe.some((p) => p.id === c.condutorId) ? c.condutorId : null,
    dias,
    motivo: c.motivo,
  });
  if (!c.paraDepartamentoId) erros.unshift('Escolha o departamento.');
  return erros;
}

export const LIMITES_DIAS = { min: EMPRESTIMO_DIAS_MIN, max: EMPRESTIMO_DIAS_MAX } as const;

/** Pedido vindo da tela (Server Action), validado antes de ir à API (R7). */
const MSG_DIAS = `Informe de ${LIMITES_DIAS.min} a ${LIMITES_DIAS.max} dias.`;
export const pedidoSchema = z.object({
  veiculoId: z.uuid({ message: 'Escolha o veículo.' }),
  paraDepartamentoId: z.uuid({ message: 'Escolha o departamento.' }),
  condutorId: z.uuid({ message: 'Escolha quem da sua equipe vai usar.' }),
  dias: z.coerce
    .number({ message: MSG_DIAS })
    .int(MSG_DIAS)
    .min(LIMITES_DIAS.min, MSG_DIAS)
    .max(LIMITES_DIAS.max, MSG_DIAS),
  motivo: z.string().trim().min(1, 'Informe o motivo.').max(500),
});

/** Chave do mapa de equipes: setor = filial + departamento. */
export const chaveEquipe = (filialId: string, departamentoId: string) =>
  `${filialId}:${departamentoId}`;

/** Equipes que a tabela precisa para os selects (saída: origem; devolução: destino). */
export function equipesNecessarias(
  lista: Emprestimo[],
): { filialId: string; departamentoId: string }[] {
  const pares = new Map<string, { filialId: string; departamentoId: string }>();
  for (const e of lista) {
    if (e.acoesPermitidas.includes('designar_saida'))
      pares.set(chaveEquipe(e.filial.id, e.departamentoOrigem.id), {
        filialId: e.filial.id,
        departamentoId: e.departamentoOrigem.id,
      });
    if (e.acoesPermitidas.includes('pedir_devolucao'))
      pares.set(chaveEquipe(e.filialDestino.id, e.departamentoDestino.id), {
        filialId: e.filialDestino.id,
        departamentoId: e.departamentoDestino.id,
      });
  }
  return [...pares.values()];
}

export type AcaoDaLinha =
  | { tipo: 'designar_saida'; chave: string; atual: PessoaEquipe | null }
  | { tipo: 'devolver'; chave: string }
  | { tipo: 'texto'; texto: string }
  | null;

/** O que a coluna de ações mostra além de "Detalhes". */
export function acaoDaLinha(e: Emprestimo): AcaoDaLinha {
  if (e.acoesPermitidas.includes('designar_saida'))
    return {
      tipo: 'designar_saida',
      chave: chaveEquipe(e.filial.id, e.departamentoOrigem.id),
      atual: e.saidaExecutor,
    };
  if (e.acoesPermitidas.includes('pedir_devolucao'))
    return { tipo: 'devolver', chave: chaveEquipe(e.filialDestino.id, e.departamentoDestino.id) };
  if (e.situacao === 'saida_pendente')
    return {
      tipo: 'texto',
      texto: e.saidaExecutor
        ? `Checklist de saída com ${e.saidaExecutor.nome}`
        : `Aguardando o ${e.departamentoOrigem.nome} indicar quem faz o checklist de saída`,
    };
  if (e.situacao === 'devolucao_pendente' && e.devolucaoExecutor)
    return { tipo: 'texto', texto: `Checklist de devolução com ${e.devolucaoExecutor.nome}` };
  return null;
}

/** Caixa da diferença saída × devolução (`critico` se houver problema novo). */
export function textoDiferenca(
  d: Pick<Detalhe, 'diferenca' | 'departamentoDestino'>,
): { variante: 'critico' | 'ok'; texto: string } | null {
  if (!d.diferenca) return null;
  const { kmRodados, combustivel, problemasNovos } = d.diferenca;
  const base = `${kmRodados.toLocaleString('pt-BR')} km rodados · combustível ${combustivel}`;
  if (!problemasNovos.length) return { variante: 'ok', texto: `${base} · sem problema novo.` };
  const rotulo = problemasNovos.length === 1 ? 'problema novo' : 'problemas novos';
  const lista = problemasNovos.join('; ');
  const ponto = /[.?!]$/.test(lista) ? '' : '.';
  return {
    variante: 'critico',
    texto: `${base} · ${rotulo}: ${lista}${ponto} Responsável: gestor do ${d.departamentoDestino.nome}.`,
  };
}

/** Título da tabela: "Empréstimos do Serviços" (um setor) ou "Todos os empréstimos". */
export function tituloTabela(visao: Visao, setores: { nome: string }[]): string {
  if (visao.autoriza || !visao.pede) return 'Todos os empréstimos';
  if (setores.length === 1) return `Empréstimos do ${setores[0]!.nome}`;
  return 'Empréstimos dos seus setores';
}

const fData = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'America/Cuiaba',
});
const fDataHora = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Cuiaba',
});
export const dataCurta = (d: Date) => fData.format(d);
export const dataHora = (d: Date) => fDataHora.format(d);

/** "N dias · motivo". */
export const resumoPedido = (e: Pick<Emprestimo, 'dias' | 'motivo'>) =>
  `${e.dias} ${e.dias === 1 ? 'dia' : 'dias'} · ${e.motivo}`;

export const NIVEIS_COMBUSTIVEL_TELA = [
  { valor: 'R', rotulo: 'Reserva' },
  { valor: '1/4', rotulo: '1/4' },
  { valor: '1/2', rotulo: '1/2' },
  { valor: '3/4', rotulo: '3/4' },
  { valor: 'C', rotulo: 'Cheio' },
] as const;

export const rotuloNivel = (n: string | null) =>
  NIVEIS_COMBUSTIVEL_TELA.find((x) => x.valor === n)?.rotulo ?? '—';

/** Textarea no padrão dos inputs do shadcn (o pacote ui não tem Textarea). */
export const CLASSE_TEXTAREA =
  'min-h-24 w-full min-w-0 resize-y rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm';
