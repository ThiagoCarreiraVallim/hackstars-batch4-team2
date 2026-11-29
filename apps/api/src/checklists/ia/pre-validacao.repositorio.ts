// Leituras da pré-validação (antes de o checklist existir): a posição da foto exigida e o
// contexto do veículo (placa, km e fotos do último checklist), para as mesmas regras do worker.
import { checklistFotos, checklistFotosExigidas, checklists, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DB } from '../../core/tokens';

export interface ContextoPreValidacao {
  placa: string | null;
  /** km do último checklist do veículo; null = sem checklist anterior. */
  kmAnterior: number | null;
  /** Mesmo SHA-256 de uma foto do último checklist do veículo. */
  repetida: boolean;
}

export abstract class PreValidacaoRepositorio {
  abstract posicaoDaFotoExigida(id: string): Promise<string | null>;
  /** null = veículo não encontrado. */
  abstract contextoVeiculo(veiculoId: string, sha256: string): Promise<ContextoPreValidacao | null>;
}

@Injectable()
export class PreValidacaoRepositorioDrizzle extends PreValidacaoRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async posicaoDaFotoExigida(id: string) {
    const [f] = await this.db
      .select({ posicao: checklistFotosExigidas.posicao })
      .from(checklistFotosExigidas)
      .where(eq(checklistFotosExigidas.id, id));
    return f?.posicao ?? null;
  }

  async contextoVeiculo(veiculoId: string, sha256: string) {
    const [v] = await this.db
      .select({ placa: veiculos.placa })
      .from(veiculos)
      .where(eq(veiculos.id, veiculoId));
    if (!v) return null;
    const [anterior] = await this.db
      .select({ id: checklists.id, km: checklists.km })
      .from(checklists)
      .where(eq(checklists.veiculoId, veiculoId))
      .orderBy(desc(checklists.realizadoEm))
      .limit(1);
    const [igual] = anterior
      ? await this.db
          .select({ id: checklistFotos.id })
          .from(checklistFotos)
          .where(
            and(eq(checklistFotos.checklistId, anterior.id), eq(checklistFotos.sha256, sha256)),
          )
          .limit(1)
      : [];
    return { placa: v.placa, kmAnterior: anterior?.km ?? null, repetida: Boolean(igual) };
  }
}
