import type { AgenteErro } from '../lib/agente.client';
import { AgenteChatClient, type CorpoTurno } from '../assistente/agente-chat.client';
import { AssistenteConversasRepositorio } from '../assistente/assistente.repositorio';
import type { Conversa, HistoricoAgente } from '../assistente/assistente.schema';

export const quadro = (evento: string, dados: unknown) =>
  `event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`;

/** Um turno completo, como o agente manda (ver packages/domain/src/__fixtures__/chat-sse.txt). */
export const TURNO_OK = [
  quadro('start', { conversationId: 'c', runId: 'r1' }),
  quadro('messages', [
    { type: 'AIMessageChunk', content: 'Em outubro, ', id: 'a1' },
    { langgraph_node: 'agente' },
  ]),
  quadro('messages', [
    { type: 'AIMessageChunk', content: 'R$ 12.345,67.', id: 'a1' },
    { langgraph_node: 'agente' },
  ]),
  quadro('done', {
    status: 'completed',
    durationMs: 10,
    ttftMs: 2,
    ferramentas: ['gastos_por_periodo'],
  }),
];

/** Corpo SSE a partir de pedaços. `segurar` = depois deles, o stream fica aberto até o abort. */
export function corpoSse(
  pedacos: string[],
  opcoes: { segurar?: boolean; falhar?: boolean; signal?: AbortSignal } = {},
): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(ctrl) {
      for (const p of pedacos) ctrl.enqueue(bytes.encode(p));
      if (opcoes.falhar) {
        // depois de um tique: erro síncrono descartaria os pedaços já enfileirados
        setTimeout(() => ctrl.error(new Error('conexão caiu')), 1);
        return;
      }
      if (!opcoes.segurar) {
        ctrl.close();
        return;
      }
      opcoes.signal?.addEventListener('abort', () => ctrl.error(opcoes.signal?.reason));
    },
  });
}

export interface ChamadaTurno {
  token: string;
  corpo: CorpoTurno;
  signal: AbortSignal;
}

/** Agente falso: grava as chamadas e responde com `pedacos` (ou erro). */
export class AgenteChatFalso extends AgenteChatClient {
  readonly turnos: ChamadaTurno[] = [];
  readonly historicos: { token: string; conversaId: string }[] = [];
  pedacos: string[] = TURNO_OK;
  segurar = false;
  falharNoMeio = false;
  erro: AgenteErro | null = null;
  historicoResposta: HistoricoAgente | null = null;
  ligado = true;

  constructor() {
    super({ url: 'http://agente.teste', chatToken: 'segredo' });
  }

  override get configurado() {
    return this.ligado;
  }

  override async abrirTurno(token: string, corpo: CorpoTurno, signal: AbortSignal) {
    this.turnos.push({ token, corpo, signal });
    if (this.erro) throw this.erro;
    return corpoSse(this.pedacos, { segurar: this.segurar, falhar: this.falharNoMeio, signal });
  }

  override async historico(token: string, conversaId: string) {
    this.historicos.push({ token, conversaId });
    if (this.erro) throw this.erro;
    return this.historicoResposta ?? { conversa_id: conversaId, mensagens: [], pendente: null };
  }
}

/** Repositório em memória das conversas (por dono). */
export class AssistenteConversasRepositorioFalso extends AssistenteConversasRepositorio {
  readonly linhas: (Conversa & { usuarioId: string })[] = [];
  private seq = 0;
  private relogio = Date.parse('2026-11-28T12:00:00Z');

  private tique() {
    this.relogio += 1000;
    return new Date(this.relogio);
  }

  private semDono({ usuarioId: _, ...c }: Conversa & { usuarioId: string }): Conversa {
    return { ...c };
  }

  async listar(usuarioId: string, limite = 100) {
    return this.linhas
      .filter((c) => c.usuarioId === usuarioId)
      .sort((a, b) => b.atualizadoEm.getTime() - a.atualizadoEm.getTime())
      .slice(0, limite)
      .map((c) => this.semDono(c));
  }

  async porId(usuarioId: string, id: string) {
    const c = this.linhas.find((x) => x.usuarioId === usuarioId && x.id === id);
    return c ? this.semDono(c) : null;
  }

  async criar(usuarioId: string, titulo: string) {
    const agora = this.tique();
    this.seq++;
    const c = {
      id: `00000000-0000-4000-a000-${String(this.seq).padStart(12, '0')}`,
      usuarioId,
      titulo,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    this.linhas.push(c);
    return this.semDono(c);
  }

  async tocar(usuarioId: string, id: string) {
    const c = this.linhas.find((x) => x.usuarioId === usuarioId && x.id === id);
    if (!c) return null;
    c.atualizadoEm = this.tique();
    return this.semDono(c);
  }

  async apagar(usuarioId: string, id: string) {
    const i = this.linhas.findIndex((x) => x.usuarioId === usuarioId && x.id === id);
    if (i < 0) return false;
    this.linhas.splice(i, 1);
    return true;
  }
}
