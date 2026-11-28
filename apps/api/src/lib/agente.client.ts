import { z } from 'zod';
import type { CondutorPendente } from '../repositories/checklist-pendente.repository';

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
  /** Mesmo valor de LEMBRETE_TOKEN no agente. Vazio = erro 503 sem chamar o agente. */
  lembreteToken?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const respostaLembretes = z.object({
  aceitos: z.number().int().nonnegative(),
  ignorados: z.number().int().nonnegative(),
});

export type ResultadoLembretes = z.infer<typeof respostaLembretes>;

/** Cliente do agente de WhatsApp (apps/agent). Erros nunca levam o corpo da resposta. */
export class AgenteClient {
  private readonly http: typeof fetch;

  constructor(private readonly options: AgenteClientOptions) {
    this.http = options.fetch ?? fetch;
  }

  /** POST /lembretes/checklist: o agente redige e envia os lembretes em background. */
  async enviarLembretesChecklist(
    semanaInicio: string,
    condutores: CondutorPendente[],
  ): Promise<ResultadoLembretes> {
    if (!this.options.lembreteToken) {
      throw new AgenteErro(503, 'Agente não configurado: defina AGENTE_LEMBRETE_TOKEN');
    }
    let res: Response;
    try {
      res = await this.http(`${this.options.url}/lembretes/checklist`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-lembrete-token': this.options.lembreteToken,
        },
        body: JSON.stringify({
          semana_inicio: semanaInicio,
          condutores: condutores.map((c) => ({
            telefone: c.telefone,
            placa: c.placa,
            ultimo_checklist_em: c.ultimoChecklistEm?.toISOString() ?? null,
          })),
        }),
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 30_000),
      });
    } catch {
      throw new AgenteErro(502, 'Agente indisponível');
    }
    if (!res.ok) throw new AgenteErro(502, `Agente recusou os lembretes (HTTP ${res.status})`);
    const dados = respostaLembretes.safeParse(await res.json().catch(() => null));
    if (!dados.success) throw new AgenteErro(502, 'Resposta inválida do agente');
    return dados.data;
  }
}
