// Avisos do empréstimo pelo WhatsApp (contrato C1, tipo `emprestimo_atualizado`). A porta
// deixa o service testável com um dublê; a implementação real usa o AgenteClient
// (AGENTE_URL + AGENTE_NOTIFICACAO_TOKEN). Sem token, os avisos ficam desligados: só um log
// sem dado pessoal. Telefone e nome nunca vão para log.
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { AgenteClient, type Notificacao } from '../lib/agente.client';

/** Papel de quem recebe: o agente escolhe o texto por ele. */
export type PapelAviso =
  'gestao_frota' | 'gestor_origem' | 'gestor_destino' | 'solicitante' | 'condutor' | 'executor';

export interface Destinatario {
  pessoaId: string;
  papel: PapelAviso;
}

export abstract class AvisosEmprestimo {
  /** Lança erro se o agente falhar (o service registra e segue). */
  abstract enviar(itens: Notificacao[]): Promise<void>;
}

/** `id_evento` do C1: um aviso por evento e pessoa. */
export function idEventoEmprestimo(emprestimoId: string, evento: string, pessoaId: string) {
  return `emprestimo:${emprestimoId}:${evento}:${pessoaId}`;
}

/** Um item por pessoa (o primeiro papel vale); quem não tem celular vai em `semTelefone`. */
export function montarAvisos(
  emprestimoId: string,
  evento: string,
  destinatarios: Destinatario[],
  telefones: Map<string, string>,
  dados: Record<string, unknown>,
): { itens: Notificacao[]; semTelefone: string[] } {
  const vistos = new Set<string>();
  const itens: Notificacao[] = [];
  const semTelefone: string[] = [];
  for (const d of destinatarios) {
    if (vistos.has(d.pessoaId)) continue;
    vistos.add(d.pessoaId);
    const telefone = telefones.get(d.pessoaId);
    if (!telefone) {
      semTelefone.push(d.pessoaId);
      continue;
    }
    itens.push({
      idEvento: idEventoEmprestimo(emprestimoId, evento, d.pessoaId),
      tipo: 'emprestimo_atualizado',
      pessoaId: d.pessoaId,
      telefone,
      dados: { ...dados, papel_destinatario: d.papel },
    });
  }
  return { itens, semTelefone };
}

@Injectable()
export class AvisosEmprestimoAgente extends AvisosEmprestimo {
  private readonly log = new Logger('AvisosEmprestimo');
  private readonly agente: AgenteClient;

  constructor(@Inject(CONFIG) config: Config) {
    super();
    this.agente = new AgenteClient({
      url: config.AGENTE_URL,
      notificacaoToken: config.AGENTE_NOTIFICACAO_TOKEN,
    });
  }

  async enviar(itens: Notificacao[]): Promise<void> {
    if (!itens.length) return;
    if (!this.agente.configurado) {
      this.log.warn(
        `${itens.length} aviso(s) de empréstimo pulados: AGENTE_NOTIFICACAO_TOKEN vazio`,
      );
      return;
    }
    await this.agente.enviarNotificacoes(itens);
  }
}
