import { registrosKm, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { EvidenciaGravada } from '../armazenamento/evidencias.schema';
import { DB } from '../core/tokens';
import { gravarKm } from './km';
import type { CriarRegistroKm, RegistroKmResposta } from './km-registros.schema';

export type NovoRegistroKm = Omit<CriarRegistroKm, 'foto'> & {
  id: string;
  foto: EvidenciaGravada | null;
};

export abstract class KmRegistrosRepositorio {
  abstract porIdMensagem(idMensagem: string): Promise<RegistroKmResposta | null>;
  abstract criar(dados: NovoRegistroKm, agora: Date): Promise<RegistroKmResposta>;
}

export function paraRegistroKm(r: typeof registrosKm.$inferSelect): RegistroKmResposta {
  return {
    id: r.id,
    veiculoId: r.veiculoId,
    condutorId: r.condutorId,
    km: r.km,
    fonte: r.fonte,
    fotoSha256: r.fotoSha256,
    origem: r.origem,
    idMensagem: r.idMensagem,
    atendimentoId: r.atendimentoId,
    registradoEm: r.registradoEm,
    revisao: r.revisao,
  };
}

@Injectable()
export class KmRegistrosRepositorioDrizzle extends KmRegistrosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async porIdMensagem(idMensagem: string) {
    const [linha] = await this.db
      .select()
      .from(registrosKm)
      .where(eq(registrosKm.idMensagem, idMensagem));
    return linha ? paraRegistroKm(linha) : null;
  }

  async criar(d: NovoRegistroKm, agora: Date) {
    const linha = await this.db.transaction((tx) =>
      gravarKm(
        tx,
        {
          id: d.id,
          veiculoId: d.veiculoId,
          condutorId: d.condutorId,
          km: d.km,
          fonte: d.fonte,
          fotoChave: d.foto?.chave ?? null,
          fotoSha256: d.foto?.sha256 ?? null,
          origem: d.origem,
          idMensagem: d.idMensagem ?? null,
          atendimentoId: d.atendimentoId ?? null,
        },
        agora,
      ),
    );
    return paraRegistroKm(linha);
  }
}
