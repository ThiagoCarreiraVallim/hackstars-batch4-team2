import type { PrismaClient } from '@prisma/client';

export interface RegistroAuditoria {
  atorId: string;
  /** Formato `entidade.verbo`, ex.: `usuario.criado`. */
  acao: string;
  entidade: string;
  entidadeId: string;
  dados?: Record<string, unknown>;
}

/** Grava no `audit_log` (append-only): só INSERT. Nunca inclua senha ou segredo em `dados`. */
export class AuditoriaRepository {
  constructor(private readonly db: Pick<PrismaClient, 'audit_log'>) {}

  async registrar(r: RegistroAuditoria): Promise<void> {
    await this.db.audit_log.create({
      data: {
        ator_id: r.atorId,
        acao: r.acao,
        entidade: r.entidade,
        entidade_id: r.entidadeId,
        origem: 'api',
        dados: (r.dados ?? undefined) as never,
      },
    });
  }
}
