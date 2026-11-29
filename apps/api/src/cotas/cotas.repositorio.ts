import { abastecimentos, condutores, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';

export interface Consumo {
  litros: number;
  abastecimentos: number;
}

/** Cota pessoal (condutores.cota_litros_mes) e consumo aprovado da pessoa num intervalo. */
export abstract class CotasRepositorio {
  /** `undefined` = pessoa não existe; `null` = sem cota. */
  abstract cotaDa(pessoaId: string): Promise<number | null | undefined>;
  abstract consumo(pessoaId: string, inicio: Date, fim: Date): Promise<Consumo>;
  abstract definirCota(pessoaId: string, litros: number | null, agora: Date): Promise<void>;
}

@Injectable()
export class CotasRepositorioDrizzle extends CotasRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async cotaDa(pessoaId: string) {
    const [linha] = await this.db
      .select({ cota: condutores.cotaLitrosMes })
      .from(condutores)
      .where(eq(condutores.id, pessoaId));
    return linha ? linha.cota : undefined;
  }

  async consumo(pessoaId: string, inicio: Date, fim: Date): Promise<Consumo> {
    const [linha] = await this.db
      .select({
        litros: sql<string>`coalesce(sum(${abastecimentos.litros}), 0)`,
        abastecimentos: sql<number>`count(*)::int`,
      })
      .from(abastecimentos)
      .where(
        and(
          eq(abastecimentos.condutorId, pessoaId),
          eq(abastecimentos.status, 'aprovado'),
          gte(abastecimentos.ocorridoEm, inicio),
          lt(abastecimentos.ocorridoEm, fim),
        ),
      );
    return { litros: Number(linha?.litros ?? 0), abastecimentos: linha?.abastecimentos ?? 0 };
  }

  async definirCota(pessoaId: string, litros: number | null, agora: Date) {
    await this.db
      .update(condutores)
      .set({ cotaLitrosMes: litros, atualizadoEm: agora })
      .where(eq(condutores.id, pessoaId));
  }
}
