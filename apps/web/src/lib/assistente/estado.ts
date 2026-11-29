// Estado do chat do assistente: um reducer puro sobre os eventos do SSE (contrato em
// @frota/domain › assistente.ts). A tela só despacha ações; quem lê o stream é `turno.ts`.
//
// A resposta do turno é a última mensagem do assistente "em curso". O texto vem em pedaços
// (`messages`, `AIMessageChunk`) por id do LangChain; a resposta reprovada pelo `validar` sai
// como `remove` e o `messages/complete` traz a versão final, que vale mais que os pedaços.
import type { ConfirmacaoChat, EventoArtifact, QuadroChat } from '@frota/domain';
import type { ConversaAssistente } from './api';

export type StatusPasso = 'pending' | 'running' | 'done';
export interface PassoPlano {
  id: string;
  title: string;
  status: StatusPasso;
}

export interface ChamadaFerramenta {
  id: string;
  nome: string;
  args: Record<string, unknown>;
}

export interface MensagemTela {
  id: string;
  papel: 'usuario' | 'assistente';
  /** Texto por id do LangChain (o `validar` pode remover um e o modelo escrever outro). */
  segmentos: { id: string; texto: string }[];
  artefatos: EventoArtifact[];
  ferramentas: ChamadaFerramenta[];
  plano: PassoPlano[] | null;
  confirmacao: ConfirmacaoChat | null;
  decisao?: 'confirmado' | 'cancelado';
  erro?: string;
  emCurso: boolean;
}

export interface EstadoChat {
  conversaId?: string;
  mensagens: MensagemTela[];
  enviando: boolean;
}

export type AcaoChat =
  | { tipo: 'carregar'; conversa: ConversaAssistente | null }
  | { tipo: 'perguntar'; id: string; texto: string }
  | { tipo: 'decidir'; id: string; aprovado: boolean }
  | { tipo: 'evento'; quadro: QuadroChat }
  | { tipo: 'falhar'; mensagem: string }
  | { tipo: 'parar' };

export const ESTADO_INICIAL: EstadoChat = { mensagens: [], enviando: false };

export const MSG_ERRO_TURNO = 'Tive um problema para responder agora. Tente de novo.';

function mensagem(id: string, papel: MensagemTela['papel'], emCurso = false): MensagemTela {
  return {
    id,
    papel,
    segmentos: [],
    artefatos: [],
    ferramentas: [],
    plano: null,
    confirmacao: null,
    emCurso,
  };
}

/** Texto visível de um `content` do LangChain (texto puro ou lista de blocos). */
export function textoDoConteudo(conteudo: unknown): string {
  if (typeof conteudo === 'string') return conteudo;
  if (!Array.isArray(conteudo)) return '';
  return conteudo
    .map((b) => {
      if (typeof b === 'string') return b;
      const bloco = b as { type?: unknown; text?: unknown };
      return bloco?.type === 'text' && typeof bloco.text === 'string' ? bloco.text : '';
    })
    .join('');
}

/** Texto da mensagem para a tela (segmentos não vazios, em parágrafos). */
export function textoDaMensagem(m: Pick<MensagemTela, 'segmentos'>): string {
  return m.segmentos
    .map((s) => s.texto.trim())
    .filter(Boolean)
    .join('\n\n');
}

/** A confirmação ainda esperando o sim/não (só a da última resposta vale). */
export function confirmacaoPendente(estado: EstadoChat): MensagemTela | null {
  const ultima = estado.mensagens.at(-1);
  return ultima?.papel === 'assistente' && ultima.confirmacao && !ultima.decisao && !ultima.emCurso
    ? ultima
    : null;
}

/** Estado a partir do histórico da API (falas, artefatos e a confirmação pendente). */
export function estadoDoHistorico(conversa: ConversaAssistente): EstadoChat {
  const mensagens = conversa.mensagens.map((m, i) => ({
    ...mensagem(m.id ?? `h${i}`, m.papel),
    segmentos: m.texto ? [{ id: m.id ?? `h${i}`, texto: m.texto }] : [],
    artefatos: m.artefatos,
    ferramentas: m.chamadas ?? [],
  }));
  if (conversa.pendente) {
    const ultima = mensagens.at(-1);
    if (ultima?.papel === 'assistente') ultima.confirmacao = conversa.pendente;
    else mensagens.push({ ...mensagem('pendente', 'assistente'), confirmacao: conversa.pendente });
  }
  return { conversaId: conversa.id, mensagens, enviando: false };
}

function comSegmento(
  segmentos: MensagemTela['segmentos'],
  id: string,
  texto: string,
  somar: boolean,
): MensagemTela['segmentos'] {
  const i = segmentos.findIndex((s) => s.id === id);
  if (i < 0) return [...segmentos, { id, texto }];
  const copia = [...segmentos];
  copia[i] = { id, texto: somar ? copia[i]!.texto + texto : texto };
  return copia;
}

type Mensagens = Extract<QuadroChat, { evento: 'messages/complete' }>['dados'];

function aplicarMensagens(m: MensagemTela, lista: Mensagens, no: string): MensagemTela {
  let atual = m;
  for (const msg of lista) {
    if (msg.type === 'remove') {
      atual = { ...atual, segmentos: atual.segmentos.filter((s) => s.id !== msg.id) };
      continue;
    }
    if (msg.type !== 'ai' && msg.type !== 'AIMessageChunk') continue;
    if (msg.tool_calls?.length) {
      const novas = msg.tool_calls
        .filter((t) => !atual.ferramentas.some((f) => f.id === t.id))
        .map((t) => ({ id: t.id, nome: t.name, args: t.args }));
      if (novas.length) atual = { ...atual, ferramentas: [...atual.ferramentas, ...novas] };
    }
    const texto = textoDoConteudo(msg.content);
    if (no === 'agente' && texto) {
      atual = { ...atual, segmentos: comSegmento(atual.segmentos, msg.id ?? no, texto, false) };
    }
  }
  return atual;
}

function aplicarEvento(m: MensagemTela, q: QuadroChat): MensagemTela {
  switch (q.evento) {
    case 'plan':
      return { ...m, plano: q.dados.steps };
    case 'messages': {
      const [msg, meta] = q.dados;
      if (meta.langgraph_node !== 'agente') return m;
      const texto = textoDoConteudo(msg.content);
      if (!texto) return m;
      const pedaco = msg.type.endsWith('Chunk');
      return { ...m, segmentos: comSegmento(m.segmentos, msg.id ?? 'agente', texto, pedaco) };
    }
    case 'updates': {
      let atual = m;
      for (const [no, valor] of Object.entries(q.dados)) {
        if (no === '__interrupt__') {
          const pedido = (valor as { value: ConfirmacaoChat }[] | undefined)?.[0]?.value;
          if (pedido) atual = { ...atual, confirmacao: pedido };
          continue;
        }
        const lista = (valor as { messages?: Mensagens } | undefined)?.messages;
        if (lista) atual = aplicarMensagens(atual, lista, no);
      }
      return atual;
    }
    case 'messages/complete': {
      const finais = q.dados
        .filter((msg) => msg.type === 'ai')
        .map((msg, i) => ({ id: msg.id ?? `final-${i}`, texto: textoDoConteudo(msg.content) }))
        .filter((s) => s.texto.trim());
      return finais.length ? { ...m, segmentos: finais } : m;
    }
    case 'artifact': {
      const outros = m.artefatos.filter((a) => a.toolCallId !== q.dados.toolCallId);
      return { ...m, artefatos: [...outros, q.dados] };
    }
    case 'error':
      return { ...m, erro: q.dados.message };
    case 'done': {
      const plano =
        q.dados.status === 'completed' && m.plano
          ? m.plano.map((p) => ({ ...p, status: 'done' as const }))
          : m.plano;
      const erro = q.dados.status === 'error' ? (m.erro ?? MSG_ERRO_TURNO) : m.erro;
      return { ...m, plano, emCurso: false, ...(erro ? { erro } : {}) };
    }
    default:
      return m;
  }
}

/** Troca a última mensagem em curso (a resposta do turno). */
function naResposta(estado: EstadoChat, f: (m: MensagemTela) => MensagemTela): EstadoChat {
  const i = estado.mensagens.findLastIndex((m) => m.emCurso);
  if (i < 0) return estado;
  const mensagens = [...estado.mensagens];
  mensagens[i] = f(mensagens[i]!);
  return { ...estado, mensagens };
}

export function reduzirChat(estado: EstadoChat, acao: AcaoChat): EstadoChat {
  switch (acao.tipo) {
    case 'carregar':
      return acao.conversa ? estadoDoHistorico(acao.conversa) : ESTADO_INICIAL;
    case 'perguntar': {
      const pergunta = {
        ...mensagem(`${acao.id}-p`, 'usuario'),
        segmentos: [{ id: `${acao.id}-p`, texto: acao.texto }],
      };
      return {
        ...estado,
        enviando: true,
        mensagens: [...estado.mensagens, pergunta, mensagem(`${acao.id}-r`, 'assistente', true)],
      };
    }
    case 'decidir': {
      const pendente = confirmacaoPendente(estado);
      if (!pendente) return estado;
      const decisao = acao.aprovado ? ('confirmado' as const) : ('cancelado' as const);
      return {
        ...estado,
        enviando: true,
        mensagens: [
          ...estado.mensagens.map((m) => (m.id === pendente.id ? { ...m, decisao } : m)),
          mensagem(`${acao.id}-r`, 'assistente', true),
        ],
      };
    }
    case 'evento': {
      const q = acao.quadro;
      const base =
        q.evento === 'start' ? { ...estado, conversaId: q.dados.conversationId } : estado;
      const novo = naResposta(base, (m) => aplicarEvento(m, q));
      return q.evento === 'done' ? { ...novo, enviando: false } : novo;
    }
    case 'falhar':
      return {
        ...naResposta(estado, (m) => ({ ...m, erro: acao.mensagem, emCurso: false })),
        enviando: false,
      };
    case 'parar':
      return {
        ...naResposta(estado, (m) => ({ ...m, emCurso: false })),
        enviando: false,
      };
  }
}
