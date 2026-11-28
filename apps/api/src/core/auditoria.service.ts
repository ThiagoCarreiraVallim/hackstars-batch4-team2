import { auditLog, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { DB } from './tokens';

export interface EventoAuditoria {
  /** `sub` do Logto, 'servico' (token do agente) ou 'sistema'. */
  atorId: string;
  /** entidade.verbo, ex.: 'veiculo.atualizado'. */
  acao: string;
  entidade: string;
  entidadeId?: string | null;
  origem?: 'api' | 'importacao' | 'sistema';
  /** Sem CPF/CNH em claro. */
  dados?: unknown;
}

/** R4: grava no audit_log (append-only; triggers no banco bloqueiam UPDATE/DELETE). */
@Injectable()
export class AuditoriaService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async registrar(evento: EventoAuditoria): Promise<void> {
    await this.db.insert(auditLog).values({
      atorId: evento.atorId,
      acao: evento.acao,
      entidade: evento.entidade,
      entidadeId: evento.entidadeId ?? null,
      origem: evento.origem ?? 'api',
      dados: evento.dados ?? null,
    });
  }
}
