// Repasse do SSE do agente para o navegador, sem mexer nos bytes (#105). Lê os quadros só para
// saber como o turno terminou (evento `done`) e para manter a garantia do contrato: `done` é
// sempre o último. Se o agente cair no meio, quem fecha o turno é a API (`error` + `done`).
import { LeitorSse, lerEventoChat, type StatusTurnoChat } from '@frota/domain';

export type StatusRepasse = StatusTurnoChat | 'cancelado';

export interface ResumoTurno {
  status: StatusRepasse;
  /** Ferramentas que o agente disse ter usado (do `done`). */
  ferramentas: string[];
}

export const MSG_QUEDA = 'A resposta foi interrompida. Tente de novo em alguns minutos.';

const quadro = (evento: string, dados: unknown) =>
  `event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`;

/** Os quadros que fecham um turno que o agente não fechou. */
export function quadrosDeQueda(duracaoMs: number): string {
  return (
    quadro('error', { code: 'AGENTE_INTERNO', message: MSG_QUEDA }) +
    quadro('done', { status: 'error', durationMs: Math.max(0, duracaoMs), ferramentas: [] })
  );
}

/**
 * Copia `corpo` para `escrever` até o fim. `cliente` abortado (navegador fechou) = 'cancelado'
 * e nada mais é escrito. Retorna como o turno terminou.
 */
export async function repassarSse(
  corpo: ReadableStream<Uint8Array>,
  escrever: (pedaco: Uint8Array | string) => void,
  cliente: AbortSignal,
  inicio = Date.now(),
): Promise<ResumoTurno> {
  const leitor = new LeitorSse();
  const texto = new TextDecoder();
  const leitura = corpo.getReader();
  let fim: ResumoTurno | null = null;
  try {
    for (;;) {
      const { value, done } = await leitura.read();
      if (done) break;
      if (cliente.aborted) break;
      escrever(value);
      for (const q of leitor.empurrar(texto.decode(value, { stream: true }))) {
        if (q.evento !== 'done') continue;
        const e = lerEventoChat(q);
        if (e?.evento === 'done')
          fim = { status: e.dados.status, ferramentas: e.dados.ferramentas };
      }
    }
  } catch {
    // agente caiu, timeout ou o próprio cancelamento (o fetch aborta o corpo)
  } finally {
    leitura.releaseLock();
  }
  if (cliente.aborted) {
    await corpo.cancel().catch(() => {});
    return { status: 'cancelado', ferramentas: fim?.ferramentas ?? [] };
  }
  if (fim) return fim;
  escrever(quadrosDeQueda(Date.now() - inicio));
  return { status: 'error', ferramentas: [] };
}
