// Correção do km do checklist depois da leitura do painel pela IA (F03, issue #54).
import { checklists, registrosKm, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, lt, max } from 'drizzle-orm';
import { DB } from '../core/tokens';
import { gravarKm } from '../km-registros/km';

export interface ChecklistDoKm {
  id: string;
  veiculoId: string;
  condutorId: string;
  km: number | null;
  realizadoEm: Date;
  criadoEm: Date;
}

export interface CorrecaoKm {
  checklistId: string;
  veiculoId: string;
  condutorId: string;
  km: number;
}

export abstract class ChecklistKmRepositorio {
  abstract checklist(id: string): Promise<ChecklistDoKm | null>;
  /** Maior km registrado do veículo ANTES do checklist (o próprio registro fica de fora). */
  abstract kmAnterior(veiculoId: string, antesDe: Date): Promise<number>;
  /** checklists.km + registros_km (fonte checklist) + km_atual do veículo (só sobe). */
  abstract corrigir(correcao: CorrecaoKm, agora: Date): Promise<void>;
}

@Injectable()
export class ChecklistKmRepositorioDrizzle extends ChecklistKmRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async checklist(id: string) {
    const [c] = await this.db
      .select({
        id: checklists.id,
        veiculoId: checklists.veiculoId,
        condutorId: checklists.condutorId,
        km: checklists.km,
        realizadoEm: checklists.realizadoEm,
        criadoEm: checklists.criadoEm,
      })
      .from(checklists)
      .where(eq(checklists.id, id));
    return c ?? null;
  }

  async kmAnterior(veiculoId: string, antesDe: Date) {
    const [r] = await this.db
      .select({ km: max(registrosKm.km) })
      .from(registrosKm)
      .where(and(eq(registrosKm.veiculoId, veiculoId), lt(registrosKm.registradoEm, antesDe)));
    return r?.km ?? 0;
  }

  async corrigir(c: CorrecaoKm, agora: Date) {
    await this.db.transaction(async (tx) => {
      await tx.update(checklists).set({ km: c.km }).where(eq(checklists.id, c.checklistId));
      await gravarKm(
        tx,
        {
          veiculoId: c.veiculoId,
          condutorId: c.condutorId,
          km: c.km,
          fonte: 'checklist',
          origem: 'web',
        },
        agora,
      );
    });
  }
}
