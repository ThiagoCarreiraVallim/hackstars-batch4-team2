// Assistente de gestão no chat web (#105): contrato SSE do `POST /assistente/chat` da API, que
// repassa o `POST /chat` do agente sem mexer nos bytes. Fonte da verdade do fio:
// `apps/agent/agent/analitico/eventos.py`; mudou lá, muda aqui. O agente grava um turno de
// exemplo em `__fixtures__/chat-sse.txt` e o teste deste arquivo valida cada quadro.
//
// Cada quadro é `event: <nome>\ndata: <json>\n\n`. `messages`, `updates` e `messages/complete`
// são os modos nativos do LangGraph (o `useLangGraphRuntime` do assistant-ui lê sem tradutor);
// os outros são do agente. `done` é sempre o último; `error` é terminal.
import { z } from 'zod';
import { artefatoSchema } from './artefatos';
import type { Papel } from './schemas';

export const EVENTOS_CHAT = [
  'start',
  'messages',
  'updates',
  'messages/complete',
  'plan',
  'artifact',
  'validation',
  'error',
  'done',
] as const;
export type EventoChat = (typeof EVENTOS_CHAT)[number];

export const STATUS_TURNO_CHAT = ['completed', 'interrupted', 'error'] as const;
export type StatusTurnoChat = (typeof STATUS_TURNO_CHAT)[number];

/** Códigos do evento `error` (erro depois que o stream abriu). */
export const CODIGOS_ERRO_CHAT = [
  'AGENTE_INTERNO',
  'API_INDISPONIVEL',
  'LIMITE_DE_PASSOS',
] as const;

/**
 * Quem conversa com o assistente (#127): gestor de departamento, gestor de frota e diretoria,
 * cada um no seu escopo. O Operacional (condutor) não.
 */
export const PAPEIS_ASSISTENTE = [
  'gestor_filial',
  'gestao_frota',
  'diretoria',
] as const satisfies readonly Papel[];

export function podeUsarAssistente(papeis: readonly string[]): boolean {
  return papeis.some((p) => (PAPEIS_ASSISTENTE as readonly string[]).includes(p));
}

/** Limite do chat web por pessoa (só perguntas; o sim/não da confirmação não conta). */
export const LIMITE_PERGUNTAS_CHAT = 20;
export const JANELA_PERGUNTAS_CHAT_MS = 10 * 60 * 1000;
export const MAX_MENSAGEM_CHAT = 2000;
export const MAX_TITULO_CONVERSA = 60;

/** Mensagem do LangChain como vai no fio (`model_dump` sem campos vazios nem `artifact`). */
export const mensagemChatSchema = z.looseObject({
  /** `ai`, `AIMessageChunk`, `human`, `tool` ou `remove` (resposta reprovada pelo `validar`). */
  type: z.string().min(1),
  id: z.string().optional(),
  content: z.union([z.string(), z.array(z.unknown())]).optional(),
  tool_calls: z
    .array(
      z.looseObject({
        id: z.string(),
        name: z.string(),
        args: z.record(z.string(), z.unknown()),
      }),
    )
    .optional(),
  tool_call_id: z.string().optional(),
  name: z.string().optional(),
  status: z.enum(['success', 'error']).optional(),
});
export type MensagemChat = z.output<typeof mensagemChatSchema>;

/** Uma escrita esperando o sim/não da pessoa (o `portao` do grafo). */
export const acaoConfirmavelSchema = z.object({
  tool_call_id: z.string(),
  ferramenta: z.string(),
  titulo: z.string(),
  argumentos: z.record(z.string(), z.unknown()),
  resumo: z.string(),
});

export const confirmacaoChatSchema = z.object({
  tipo: z.literal('confirmacao'),
  acoes: z.array(acaoConfirmavelSchema).min(1),
  /** A pergunta pronta, como o canal web desenha ("… Confirma?"). */
  texto: z.string(),
});
export type ConfirmacaoChat = z.output<typeof confirmacaoChatSchema>;

const atualizacaoDeNo = z.object({ messages: z.array(mensagemChatSchema).min(1) });

export const eventoStartSchema = z.object({
  conversationId: z.string().min(1),
  runId: z.string().min(1),
});

/** `[mensagem, metadados]`: só o texto do nó `agente`. */
export const eventoMessagesSchema = z.tuple([
  mensagemChatSchema,
  z.looseObject({ langgraph_node: z.string() }),
]);

/** Por nó, só `messages`; `__interrupt__` = pedido de confirmação. */
export const eventoUpdatesSchema = z
  .object({
    __interrupt__: z
      .array(z.object({ id: z.string().nullable(), value: confirmacaoChatSchema }))
      .optional(),
  })
  .catchall(atualizacaoDeNo);

export const eventoMessagesCompleteSchema = z.array(mensagemChatSchema);

export const eventoPlanSchema = z.object({
  steps: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      status: z.enum(['pending', 'running', 'done']),
    }),
  ),
});

/** O artefato da ferramenta (`artefatos.ts`), pendurado no cartão da chamada. */
export const eventoArtifactSchema = z.intersection(
  z.object({ toolCallId: z.string().min(1) }),
  artefatoSchema,
);
export type EventoArtifact = z.output<typeof eventoArtifactSchema>;

/** Toda quantia da resposta existe num artefato? `issues` = o que não bateu. */
export const eventoValidationSchema = z.object({ ok: z.boolean(), issues: z.array(z.string()) });

export const eventoErrorSchema = z.object({
  code: z.union([z.enum(CODIGOS_ERRO_CHAT), z.string().min(1)]),
  message: z.string(),
});

export const eventoDoneSchema = z.object({
  status: z.enum(STATUS_TURNO_CHAT),
  durationMs: z.number().int().min(0),
  /** Até o primeiro texto visível; ausente quando nada apareceu (ex.: só pediu confirmação). */
  ttftMs: z.number().int().min(0).optional(),
  /** Ferramentas executadas no turno (sem argumentos). */
  ferramentas: z.array(z.string()),
});
export type EventoDone = z.output<typeof eventoDoneSchema>;

export const SCHEMAS_EVENTO_CHAT = {
  start: eventoStartSchema,
  messages: eventoMessagesSchema,
  updates: eventoUpdatesSchema,
  'messages/complete': eventoMessagesCompleteSchema,
  plan: eventoPlanSchema,
  artifact: eventoArtifactSchema,
  validation: eventoValidationSchema,
  error: eventoErrorSchema,
  done: eventoDoneSchema,
} satisfies Record<EventoChat, z.ZodType>;

export type DadosEventoChat = {
  [E in EventoChat]: z.output<(typeof SCHEMAS_EVENTO_CHAT)[E]>;
};
export type QuadroChat = {
  [E in EventoChat]: { evento: E; dados: DadosEventoChat[E] };
}[EventoChat];

/** Um quadro cru (`event:` + `data:`), antes de validar. */
export interface QuadroSse {
  evento: string;
  data: string;
}

/**
 * Lê o stream aos pedaços: devolve os quadros completos e guarda o resto para o próximo
 * pedaço. Aceita `\n` e `\r\n`; linhas `data:` repetidas juntam com `\n` (como o EventSource).
 */
export class LeitorSse {
  private resto = '';

  empurrar(pedaco: string): QuadroSse[] {
    this.resto += pedaco.replace(/\r\n/g, '\n');
    const quadros: QuadroSse[] = [];
    let fim = this.resto.indexOf('\n\n');
    while (fim >= 0) {
      const bloco = this.resto.slice(0, fim);
      this.resto = this.resto.slice(fim + 2);
      const quadro = lerBloco(bloco);
      if (quadro) quadros.push(quadro);
      fim = this.resto.indexOf('\n\n');
    }
    return quadros;
  }
}

function lerBloco(bloco: string): QuadroSse | null {
  let evento = 'message';
  const dados: string[] = [];
  for (const linha of bloco.split('\n')) {
    if (linha.startsWith(':')) continue; // comentário (keep-alive)
    const i = linha.indexOf(':');
    const campo = i < 0 ? linha : linha.slice(0, i);
    const valor = i < 0 ? '' : linha.slice(i + 1).replace(/^ /, '');
    if (campo === 'event') evento = valor;
    else if (campo === 'data') dados.push(valor);
  }
  return dados.length ? { evento, data: dados.join('\n') } : null;
}

/** Quadro cru → evento validado do contrato; `null` = evento desconhecido ou fora do schema. */
export function lerEventoChat(quadro: QuadroSse): QuadroChat | null {
  if (!(EVENTOS_CHAT as readonly string[]).includes(quadro.evento)) return null;
  const evento = quadro.evento as EventoChat;
  let json: unknown;
  try {
    json = JSON.parse(quadro.data);
  } catch {
    return null;
  }
  const lido = SCHEMAS_EVENTO_CHAT[evento].safeParse(json);
  return lido.success ? ({ evento, dados: lido.data } as QuadroChat) : null;
}

/** Corpo do `POST /assistente/chat` (snake_case no fio: `conversa_id`, `retomada.aprovado`). */
export const pedidoChatSchema = z
  .object({
    conversaId: z.uuid().optional(),
    mensagem: z.string().trim().min(1).max(MAX_MENSAGEM_CHAT).optional(),
    /** Resposta ao botão da confirmação pendente. */
    retomada: z.object({ aprovado: z.boolean() }).strict().optional(),
  })
  .strict()
  .refine((p) => (p.mensagem === undefined) !== (p.retomada === undefined), {
    message: 'Envie mensagem ou retomada (um dos dois).',
    path: ['mensagem'],
  })
  .refine((p) => p.retomada === undefined || p.conversaId !== undefined, {
    message: 'A retomada precisa de conversa_id.',
    path: ['conversaId'],
  });
export type PedidoChat = z.output<typeof pedidoChatSchema>;

/** Título da conversa a partir da primeira pergunta: uma linha, até 60 caracteres. */
export function tituloDaConversa(pergunta: string, max = MAX_TITULO_CONVERSA): string {
  const linha = pergunta.replace(/\s+/g, ' ').trim();
  if (!linha) return 'Nova conversa';
  if (linha.length <= max) return linha;
  const corte = linha.slice(0, max - 1);
  const espaco = corte.lastIndexOf(' ');
  return `${(espaco > max / 2 ? corte.slice(0, espaco) : corte).replace(/[\s,;:.-]+$/, '')}…`;
}
