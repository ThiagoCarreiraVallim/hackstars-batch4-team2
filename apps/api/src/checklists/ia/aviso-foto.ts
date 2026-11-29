// Aviso pelo WhatsApp de foto do checklist reprovada: C1 (POST {AGENTE_URL}/notificacoes),
// tipo de extensão `checklist_foto_reprovada` (#39). Falha do agente não desfaz nada: só loga.
import { Logger } from '@nestjs/common';

export interface AvisoFotoReprovada {
  /** checklist_foto_reprovada:{checklistId}:{ids das fotos recusadas, ordenados} */
  idEvento: string;
  pessoaId: string;
  telefone: string;
  dados: { placa: string; checklist_id: string; posicoes: string[]; motivo?: string };
}

export interface OpcoesAvisoFoto {
  /** URL base do agente, sem barra final. */
  url: string;
  /** NOTIFICACAO_TOKEN do agente. Vazio = só loga. */
  token?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Só ids e códigos; nunca telefone. */
  log?: (mensagem: string) => void;
}

export type ResultadoAviso = 'enviado' | 'sem_token' | 'falhou';

export const TIPO_AVISO_FOTO = 'checklist_foto_reprovada';

export function idEventoFotoReprovada(checklistId: string, fotosRecusadas: string[]) {
  return `${TIPO_AVISO_FOTO}:${checklistId}:${[...fotosRecusadas].sort().join(',')}`;
}

export class AvisoFoto {
  private readonly http: typeof fetch;
  private readonly log: (mensagem: string) => void;

  constructor(private readonly opcoes: OpcoesAvisoFoto) {
    this.http = opcoes.fetch ?? fetch;
    const logger = new Logger('AvisoFoto');
    this.log = opcoes.log ?? ((m) => logger.warn(m));
  }

  async avisar(aviso: AvisoFotoReprovada): Promise<ResultadoAviso> {
    if (!this.opcoes.token) {
      this.log(`aviso ${aviso.idEvento} não enviado: AGENTE_NOTIFICACAO_TOKEN vazio`);
      return 'sem_token';
    }
    try {
      const res = await this.http(`${this.opcoes.url}/notificacoes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-notificacao-token': this.opcoes.token },
        body: JSON.stringify({
          itens: [
            {
              id_evento: aviso.idEvento,
              tipo: TIPO_AVISO_FOTO,
              pessoa_id: aviso.pessoaId,
              telefone: aviso.telefone,
              dados: aviso.dados,
            },
          ],
        }),
        signal: AbortSignal.timeout(this.opcoes.timeoutMs ?? 10_000),
      });
      if (!res.ok) {
        this.log(`aviso ${aviso.idEvento} recusado pelo agente (HTTP ${res.status})`);
        return 'falhou';
      }
      return 'enviado';
    } catch {
      this.log(`aviso ${aviso.idEvento} falhou: agente indisponível`);
      return 'falhou';
    }
  }
}
