import { chamados, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import type { EvidenciaGravada } from '../armazenamento/evidencias.schema';
import { DB } from '../core/tokens';
import type { ChamadoResposta, CriarChamado, FiltrosChamados } from './chamados.schema';

export type NovoChamado = Omit<CriarChamado, 'foto'> & {
  id: string;
  foto: EvidenciaGravada | null;
};

export abstract class ChamadosRepositorio {
  abstract listar(filtros: FiltrosChamados): Promise<ChamadoResposta[]>;
  abstract porIdMensagem(idMensagem: string): Promise<ChamadoResposta | null>;
  abstract criar(dados: NovoChamado, agora: Date): Promise<ChamadoResposta>;
}

export function paraChamado(c: typeof chamados.$inferSelect): ChamadoResposta {
  return {
    id: c.id,
    veiculoId: c.veiculoId,
    abertoPor: c.abertoPor,
    canal: c.canal,
    categoria: c.categoria,
    prioridade: c.prioridade,
    status: c.status,
    slaHoras: c.slaHoras,
    responsavel: c.responsavel,
    descricao: c.descricao,
    abertoEm: c.abertoEm,
    resolvidoEm: c.resolvidoEm,
    idMensagem: c.idMensagem,
    atendimentoId: c.atendimentoId,
    temFoto: c.fotoChave !== null,
    fotoSha256: c.fotoSha256,
    simulado: c.simulado,
  };
}

@Injectable()
export class ChamadosRepositorioDrizzle extends ChamadosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async listar(f: FiltrosChamados) {
    const linhas = await this.db
      .select()
      .from(chamados)
      .where(
        and(
          f.veiculoId ? eq(chamados.veiculoId, f.veiculoId) : undefined,
          f.abertoPor ? eq(chamados.abertoPor, f.abertoPor) : undefined,
          f.status ? eq(chamados.status, f.status) : undefined,
          f.atendimentoId ? eq(chamados.atendimentoId, f.atendimentoId) : undefined,
        ),
      )
      .orderBy(desc(chamados.abertoEm))
      .limit(f.limite)
      .offset(f.offset);
    return linhas.map(paraChamado);
  }

  async porIdMensagem(idMensagem: string) {
    const [linha] = await this.db
      .select()
      .from(chamados)
      .where(eq(chamados.idMensagem, idMensagem));
    return linha ? paraChamado(linha) : null;
  }

  async criar(d: NovoChamado, agora: Date) {
    const [novo] = await this.db
      .insert(chamados)
      .values({
        id: d.id,
        veiculoId: d.veiculoId ?? null,
        abertoPor: d.abertoPor,
        canal: d.origem,
        categoria: d.categoria,
        prioridade: d.prioridade,
        descricao: d.descricao,
        abertoEm: agora,
        idMensagem: d.idMensagem ?? null,
        atendimentoId: d.atendimentoId ?? null,
        fotoChave: d.foto?.chave ?? null,
        fotoSha256: d.foto?.sha256 ?? null,
        criadoEm: agora,
        atualizadoEm: agora,
      })
      .returning();
    return paraChamado(novo!);
  }
}
