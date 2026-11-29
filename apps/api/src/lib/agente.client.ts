import { z } from 'zod';

/** Falha ao falar com o agente. `status` segue a semântica HTTP (502 ou 503); sem dado pessoal. */
export class AgenteErro extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AgenteErro';
  }
}

export interface AgenteClientOptions {
  /** URL base do agente, sem barra final (ex.: http://localhost:8000). */
  url: string;
  /** Mesmo valor de NOTIFICACAO_TOKEN no agente. Vazio = erro 503 sem chamar o agente. */
  notificacaoToken?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** Tipos de aviso do contrato C1 (o agente monta o texto pelo tipo). */
export const TIPOS_NOTIFICACAO = [
  'checklist_lembrete',
  'checklist_bloqueio',
  'checklist_em_aprovacao',
  'checklist_liberado',
  'chamado_atualizado',
  'emprestimo_atualizado',
] as const;
export type TipoNotificacao = (typeof TIPOS_NOTIFICACAO)[number];

/** Um aviso do C1. Telefone é dado pessoal: nunca vai para log nem para mensagem de erro. */
export interface Notificacao {
  /** Único e determinístico: o agente não repete o mesmo `idEvento`. */
  idEvento: string;
  tipo: TipoNotificacao;
  pessoaId: string;
  /** E.164 (+5566999990001). */
  telefone: string;
  /** Campos do tipo, já em snake_case (ex.: `{ placa, prazo, aprovacao_ate }`). */
  dados: Record<string, unknown>;
}

const respostaNotificacoes = z.object({
  aceitos: z.number().int().nonnegative(),
  ignorados: z.number().int().nonnegative(),
});

export type ResultadoNotificacoes = z.infer<typeof respostaNotificacoes>;

/** Cliente do agente de WhatsApp (apps/agent). Erros nunca levam o corpo da resposta. */
export class AgenteClient {
  private readonly http: typeof fetch;

  constructor(private readonly options: AgenteClientOptions) {
    this.http = options.fetch ?? fetch;
  }

  /** false = sem AGENTE_NOTIFICACAO_TOKEN: quem chama pula os avisos. */
  get configurado(): boolean {
    return Boolean(this.options.notificacaoToken);
  }

  /** C1: POST /notificacoes. O agente envia em background e ignora `id_evento` repetido. */
  async enviarNotificacoes(itens: Notificacao[]): Promise<ResultadoNotificacoes> {
    if (!this.options.notificacaoToken) {
      throw new AgenteErro(503, 'Agente não configurado: defina AGENTE_NOTIFICACAO_TOKEN');
    }
    let res: Response;
    try {
      res = await this.http(`${this.options.url}/notificacoes`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-notificacao-token': this.options.notificacaoToken,
        },
        body: JSON.stringify({
          itens: itens.map((i) => ({
            id_evento: i.idEvento,
            tipo: i.tipo,
            pessoa_id: i.pessoaId,
            telefone: i.telefone,
            dados: i.dados,
          })),
        }),
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 30_000),
      });
    } catch {
      throw new AgenteErro(502, 'Agente indisponível');
    }
    if (!res.ok) throw new AgenteErro(502, `Agente recusou os avisos (HTTP ${res.status})`);
    const dados = respostaNotificacoes.safeParse(await res.json().catch(() => null));
    if (!dados.success) throw new AgenteErro(502, 'Resposta inválida do agente');
    return dados.data;
  }
}
