import type { TipoResumo } from '@frota/domain';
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
  'checklist_recusado',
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

/** Datas AAAA-MM-DD (inclusivas), no relógio de Cuiabá. */
export interface IntervaloResumo {
  de: string;
  ate: string;
}

/** Um resumo agendado (#104): o agente roda o grafo analítico pela pessoa e envia. */
export interface ResumoAgendado {
  /** `resumo:<tipo>:<usuario>:<data do agendamento>`; o agente não repete. */
  idEvento: string;
  tipo: TipoResumo;
  usuarioId: string;
  /** E.164 (+5566999990001). Nunca vai para log nem para mensagem de erro. */
  telefone: string;
  periodo: IntervaloResumo;
  anterior: IntervaloResumo | null;
}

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
    return this.postar('/notificacoes', 'os avisos', {
      itens: itens.map((i) => ({
        id_evento: i.idEvento,
        tipo: i.tipo,
        pessoa_id: i.pessoaId,
        telefone: i.telefone,
        dados: i.dados,
      })),
    });
  }

  /**
   * #104: POST /resumos, com o mesmo token do C1. O agente confere o consentimento, roda o
   * grafo analítico com a pergunta fixa do tipo e envia em background.
   */
  async enviarResumos(itens: ResumoAgendado[]): Promise<ResultadoNotificacoes> {
    return this.postar('/resumos', 'os resumos', {
      itens: itens.map((i) => ({
        id_evento: i.idEvento,
        tipo: i.tipo,
        usuario_id: i.usuarioId,
        telefone: i.telefone,
        periodo: i.periodo,
        anterior: i.anterior,
      })),
    });
  }

  private async postar(
    caminho: string,
    oque: string,
    corpo: unknown,
  ): Promise<ResultadoNotificacoes> {
    if (!this.options.notificacaoToken) {
      throw new AgenteErro(503, 'Agente não configurado: defina AGENTE_NOTIFICACAO_TOKEN');
    }
    let res: Response;
    try {
      res = await this.http(`${this.options.url}${caminho}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-notificacao-token': this.options.notificacaoToken,
        },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 30_000),
      });
    } catch {
      throw new AgenteErro(502, 'Agente indisponível');
    }
    if (!res.ok) throw new AgenteErro(502, `Agente recusou ${oque} (HTTP ${res.status})`);
    const dados = respostaNotificacoes.safeParse(await res.json().catch(() => null));
    if (!dados.success) throw new AgenteErro(502, 'Resposta inválida do agente');
    return dados.data;
  }
}
