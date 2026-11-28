import { comprovantesAbastecimento, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { EvidenciaGravada } from '../armazenamento/evidencias.schema';
import { DB } from '../core/tokens';
import type { ComprovanteResposta, CriarComprovante } from './comprovantes.schema';

export type NovoComprovante = Omit<CriarComprovante, 'foto'> & {
  id: string;
  foto: EvidenciaGravada | null;
};

export abstract class ComprovantesRepositorio {
  abstract porIdMensagem(idMensagem: string): Promise<ComprovanteResposta | null>;
  abstract criar(dados: NovoComprovante, agora: Date): Promise<ComprovanteResposta>;
}

function paraComprovante(c: typeof comprovantesAbastecimento.$inferSelect): ComprovanteResposta {
  return {
    id: c.id,
    veiculoId: c.veiculoId,
    condutorId: c.condutorId,
    abastecimentoId: c.abastecimentoId,
    observacao: c.observacao,
    litros: c.litros,
    valor: c.valor,
    km: c.km,
    fotoSha256: c.fotoSha256,
    fotoMimetype: c.fotoMimetype,
    origem: c.origem,
    idMensagem: c.idMensagem,
    atendimentoId: c.atendimentoId,
    registradoEm: c.registradoEm,
    revisao: c.revisao,
  };
}

@Injectable()
export class ComprovantesRepositorioDrizzle extends ComprovantesRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async porIdMensagem(idMensagem: string) {
    const [linha] = await this.db
      .select()
      .from(comprovantesAbastecimento)
      .where(eq(comprovantesAbastecimento.idMensagem, idMensagem));
    return linha ? paraComprovante(linha) : null;
  }

  async criar(d: NovoComprovante, agora: Date) {
    const [novo] = await this.db
      .insert(comprovantesAbastecimento)
      .values({
        id: d.id,
        veiculoId: d.veiculoId,
        condutorId: d.condutorId,
        observacao: d.observacao,
        litros: d.litros ?? null,
        valor: d.valor ?? null,
        km: d.km ?? null,
        fotoChave: d.foto?.chave ?? null,
        fotoSha256: d.foto?.sha256 ?? null,
        fotoMimetype: d.foto?.mimetype ?? null,
        origem: d.origem,
        idMensagem: d.idMensagem ?? null,
        atendimentoId: d.atendimentoId ?? null,
        registradoEm: agora,
        criadoEm: agora,
      })
      .returning();
    return paraComprovante(novo!);
  }
}
