// Cliente do chat web do agente (apps/agent, #105): POST /chat (SSE) e GET /chat/conversas/:id.
// Duas credenciais: x-chat-token (AGENTE_CHAT_TOKEN = CHAT_TOKEN do agente: é a API chamando) e
// o Bearer do token delegado da pessoa. Erros nunca levam o corpo da resposta nem o token.
import { AgenteErro } from '../lib/agente.client';
import { historicoAgenteSchema, type HistoricoAgente } from './assistente.schema';

export interface AgenteChatOptions {
  /** URL base do agente, sem barra final. */
  url: string;
  /** Vazio = 503 sem chamar o agente. */
  chatToken?: string;
  fetch?: typeof fetch;
  /** Teto do histórico (o turno não tem teto aqui: quem corta é quem chama, pelo signal). */
  timeoutMs?: number;
}

export interface CorpoTurno {
  conversaId: string;
  mensagem?: string;
  retomada?: { aprovado: boolean };
}

/** Status do agente antes do stream → status da API. */
function erroDoAgente(status: number): AgenteErro {
  if (status === 409) return new AgenteErro(409, 'Não há confirmação esperando nesta conversa.');
  if (status === 503) return new AgenteErro(503, 'O assistente está indisponível agora.');
  return new AgenteErro(502, `O assistente recusou o pedido (HTTP ${status}).`);
}

export class AgenteChatClient {
  private readonly http: typeof fetch;

  constructor(private readonly options: AgenteChatOptions) {
    this.http = options.fetch ?? fetch;
  }

  get configurado(): boolean {
    return Boolean(this.options.chatToken);
  }

  private cabecalhos(token: string): Record<string, string> {
    if (!this.options.chatToken) {
      throw new AgenteErro(503, 'Assistente não configurado: defina AGENTE_CHAT_TOKEN.');
    }
    return { 'x-chat-token': this.options.chatToken, authorization: `Bearer ${token}` };
  }

  /** Abre o turno; devolve o corpo SSE cru. `signal` abortado = o agente para o run. */
  async abrirTurno(
    tokenDelegado: string,
    corpo: CorpoTurno,
    signal: AbortSignal,
  ): Promise<ReadableStream<Uint8Array>> {
    const headers = this.cabecalhos(tokenDelegado);
    let res: Response;
    try {
      res = await this.http(`${this.options.url}/chat`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({
          conversa_id: corpo.conversaId,
          ...(corpo.mensagem !== undefined ? { mensagem: corpo.mensagem } : {}),
          ...(corpo.retomada ? { retomada: corpo.retomada } : {}),
        }),
        signal,
      });
    } catch (erro) {
      if (signal.aborted) throw erro;
      throw new AgenteErro(502, 'Assistente indisponível.');
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw erroDoAgente(res.status);
    }
    if (!res.body || !(res.headers.get('content-type') ?? '').startsWith('text/event-stream')) {
      await res.body?.cancel().catch(() => {});
      throw new AgenteErro(502, 'Resposta inválida do assistente.');
    }
    return res.body;
  }

  /** As falas da conversa, do checkpointer do agente (só a thread da dona do token). */
  async historico(tokenDelegado: string, conversaId: string): Promise<HistoricoAgente> {
    const headers = this.cabecalhos(tokenDelegado);
    let res: Response;
    try {
      res = await this.http(
        `${this.options.url}/chat/conversas/${encodeURIComponent(conversaId)}`,
        {
          headers,
          signal: AbortSignal.timeout(this.options.timeoutMs ?? 15_000),
        },
      );
    } catch {
      throw new AgenteErro(502, 'Assistente indisponível.');
    }
    if (!res.ok) throw erroDoAgente(res.status);
    const dados = historicoAgenteSchema.safeParse(await res.json().catch(() => null));
    if (!dados.success) throw new AgenteErro(502, 'Resposta inválida do assistente.');
    return dados.data;
  }
}
