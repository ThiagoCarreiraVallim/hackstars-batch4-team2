// Cliente da API do assistente (#105) no servidor do web: o token do Logto não vai ao
// navegador. A lista e a conversa passam pelo zod antes de chegar à tela (R7); o turno do chat é
// repassado em SSE sem mexer nos bytes (o navegador valida cada quadro com o contrato de
// @frota/domain › assistente.ts).
import {
  acaoConfirmavelSchema,
  eventoArtifactSchema,
  type ConfirmacaoChat,
  type EventoArtifact,
  type PedidoChat,
} from '@frota/domain';
import { z } from 'zod';
import { ApiError, mensagemDeErro } from '../usuarios/api';
import type { ChamadaFerramenta } from './estado';

export { ApiError };

const dataHora = z.iso.datetime({ offset: true });

export const conversaResumoSchema = z
  .object({ id: z.string(), titulo: z.string(), criado_em: dataHora, atualizado_em: dataHora })
  .transform((c) => ({
    id: c.id,
    titulo: c.titulo,
    criadoEm: c.criado_em,
    atualizadoEm: c.atualizado_em,
  }));
export type ConversaResumo = z.output<typeof conversaResumoSchema>;

/** Artefato fora do contrato (ou de `kind` desconhecido) é descartado, sem derrubar a conversa. */
const artefatosValidos = z
  .array(z.unknown())
  .optional()
  .transform((lista) =>
    (lista ?? []).flatMap((a) => {
      const lido = eventoArtifactSchema.safeParse(a);
      return lido.success ? [lido.data] : [];
    }),
  );

/** A chamada de cada artefato (#107: o "Fixar no painel" do histórico precisa da consulta). */
const chamadaSchema = z.object({
  id: z.string(),
  nome: z.string(),
  args: z.record(z.string(), z.unknown()),
});
const chamadasValidas = z
  .array(z.unknown())
  .optional()
  .transform((lista) =>
    (lista ?? []).flatMap((c) => {
      const lida = chamadaSchema.safeParse(c);
      return lida.success ? [lida.data] : [];
    }),
  );

const mensagemHistoricoSchema = z.object({
  id: z.string().nullable(),
  papel: z.enum(['usuario', 'assistente']),
  texto: z.string(),
  artefatos: artefatosValidos,
  chamadas: chamadasValidas,
});
export interface MensagemHistorico {
  id: string | null;
  papel: 'usuario' | 'assistente';
  texto: string;
  artefatos: EventoArtifact[];
  /** A chamada de cada artefato (pode faltar em conversa antiga). */
  chamadas?: ChamadaFerramenta[];
}

const pendenteSchema = z
  .object({ id: z.string().nullable(), acoes: z.array(z.unknown()), texto: z.string() })
  .transform((p): ConfirmacaoChat | null => {
    const acoes = p.acoes.flatMap((a) => {
      const lida = acaoConfirmavelSchema.safeParse(a);
      return lida.success ? [lida.data] : [];
    });
    return acoes.length ? { tipo: 'confirmacao', acoes, texto: p.texto } : null;
  });

export const conversaSchema = z
  .object({
    id: z.string(),
    titulo: z.string(),
    criado_em: dataHora,
    atualizado_em: dataHora,
    mensagens: z.array(mensagemHistoricoSchema),
    pendente: pendenteSchema.nullable(),
  })
  .transform((c) => ({
    id: c.id,
    titulo: c.titulo,
    criadoEm: c.criado_em,
    atualizadoEm: c.atualizado_em,
    mensagens: c.mensagens as MensagemHistorico[],
    pendente: c.pendente,
  }));
export type ConversaAssistente = z.output<typeof conversaSchema>;

/** Corpo do POST /assistente/chat em snake_case (o ZodPipe da API converte). */
export function corpoDoPedido(p: PedidoChat): Record<string, unknown> {
  return {
    ...(p.conversaId ? { conversa_id: p.conversaId } : {}),
    ...(p.mensagem !== undefined ? { mensagem: p.mensagem } : {}),
    ...(p.retomada ? { retomada: { aprovado: p.retomada.aprovado } } : {}),
  };
}

export class AssistenteApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async listar(): Promise<ConversaResumo[]> {
    const res = await this.requisitar('GET', '/assistente/conversas');
    return z.array(conversaResumoSchema).parse(await res.json().catch(() => null));
  }

  async conversa(id: string): Promise<ConversaAssistente> {
    const res = await this.requisitar('GET', `/assistente/conversas/${encodeURIComponent(id)}`);
    return conversaSchema.parse(await res.json().catch(() => null));
  }

  /** Abre o turno; a resposta é o SSE da API (erro antes do primeiro byte vira ApiError). */
  async abrirTurno(pedido: PedidoChat, signal?: AbortSignal): Promise<Response> {
    return this.requisitar('POST', '/assistente/chat', corpoDoPedido(pedido), signal);
  }

  private async requisitar(
    metodo: string,
    caminho: string,
    corpo?: unknown,
    signal?: AbortSignal,
  ): Promise<Response> {
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        signal,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(corpo === undefined
            ? {}
            : { 'content-type': 'application/json', accept: 'text/event-stream' }),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch (erro) {
      if (signal?.aborted) throw erro;
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    if (!res.ok) {
      const erro: unknown = await res.json().catch(() => ({}));
      throw new ApiError(res.status, mensagemDeErro(erro) ?? `Falha na API (${res.status})`);
    }
    return res;
  }
}
