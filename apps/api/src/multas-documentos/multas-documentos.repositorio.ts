import { documentos, multas, veiculos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, type SQL } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type {
  AtualizarDocumento,
  AtualizarMulta,
  CriarDocumento,
  CriarMulta,
  DocumentoLinha,
  FiltrosDocumentos,
  FiltrosMultas,
  MultaLinha,
} from './multas-documentos.schema';

export abstract class MultasDocumentosRepositorio {
  /** Sem paginação: o service filtra por prazo e pagina. */
  abstract multas(
    f: Omit<FiltrosMultas, 'limite' | 'offset' | 'prazo' | 'diasAlerta'>,
  ): Promise<MultaLinha[]>;
  abstract multaPorId(id: string): Promise<MultaLinha | null>;
  abstract criarMulta(d: CriarMulta, agora: Date): Promise<MultaLinha>;
  abstract atualizarMulta(id: string, d: AtualizarMulta, agora: Date): Promise<MultaLinha | null>;
  abstract documentos(
    f: Omit<FiltrosDocumentos, 'limite' | 'offset' | 'vencimento'>,
  ): Promise<DocumentoLinha[]>;
  abstract documentoPorId(id: string): Promise<DocumentoLinha | null>;
  abstract criarDocumento(d: CriarDocumento, agora: Date): Promise<DocumentoLinha>;
  abstract atualizarDocumento(
    id: string,
    d: AtualizarDocumento,
    agora: Date,
  ): Promise<DocumentoLinha | null>;
}

@Injectable()
export class MultasDocumentosRepositorioDrizzle extends MultasDocumentosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private async consultaMultas(onde: SQL | undefined) {
    const linhas = await this.db
      .select({ m: multas, placa: veiculos.placa })
      .from(multas)
      .innerJoin(veiculos, eq(veiculos.id, multas.veiculoId))
      .where(onde)
      .orderBy(desc(multas.dataInfracao));
    return linhas.map(({ m, placa }): MultaLinha => ({
      id: m.id,
      veiculoId: m.veiculoId,
      placa,
      condutorId: m.condutorId,
      dataInfracao: m.dataInfracao,
      codigoInfracao: m.codigoInfracao,
      ait: m.ait,
      local: m.local,
      descricao: m.descricao,
      valor: Number(m.valor),
      prazoRecurso: m.prazoRecurso,
      prazoIndicacao: m.prazoIndicacao,
      status: m.status,
      simulado: m.simulado,
    }));
  }

  multas(f: Omit<FiltrosMultas, 'limite' | 'offset' | 'prazo' | 'diasAlerta'>) {
    return this.consultaMultas(
      and(
        f.veiculoId ? eq(multas.veiculoId, f.veiculoId) : undefined,
        f.condutorId ? eq(multas.condutorId, f.condutorId) : undefined,
        f.status ? eq(multas.status, f.status) : undefined,
      ),
    );
  }

  async multaPorId(id: string) {
    const [m] = await this.consultaMultas(eq(multas.id, id));
    return m ?? null;
  }

  async criarMulta({ valor, ...d }: CriarMulta, agora: Date) {
    const [m] = await this.db
      .insert(multas)
      .values({ ...d, valor: String(valor), criadoEm: agora, atualizadoEm: agora })
      .returning({ id: multas.id });
    return (await this.multaPorId(m!.id))!;
  }

  async atualizarMulta(id: string, { valor, ...d }: AtualizarMulta, agora: Date) {
    const [m] = await this.db
      .update(multas)
      .set({ ...d, ...(valor !== undefined && { valor: String(valor) }), atualizadoEm: agora })
      .where(eq(multas.id, id))
      .returning({ id: multas.id });
    return m ? this.multaPorId(id) : null;
  }

  private async consultaDocumentos(onde: SQL | undefined) {
    const linhas = await this.db
      .select({ d: documentos, placa: veiculos.placa })
      .from(documentos)
      .leftJoin(veiculos, eq(veiculos.id, documentos.veiculoId))
      .where(onde)
      .orderBy(asc(documentos.vencimento));
    return linhas.map(({ d, placa }): DocumentoLinha => ({
      id: d.id,
      veiculoId: d.veiculoId,
      placa,
      condutorId: d.condutorId,
      tipo: d.tipo,
      descricao: d.descricao,
      vencimento: d.vencimento,
      prazoEnvioDias: d.prazoEnvioDias,
      enviado: !!d.url,
      revisao: d.revisao,
      simulado: d.simulado,
    }));
  }

  documentos(f: Omit<FiltrosDocumentos, 'limite' | 'offset' | 'vencimento'>) {
    return this.consultaDocumentos(
      and(
        f.veiculoId ? eq(documentos.veiculoId, f.veiculoId) : undefined,
        f.condutorId ? eq(documentos.condutorId, f.condutorId) : undefined,
        f.tipo ? eq(documentos.tipo, f.tipo) : undefined,
      ),
    );
  }

  async documentoPorId(id: string) {
    const [d] = await this.consultaDocumentos(eq(documentos.id, id));
    return d ?? null;
  }

  async criarDocumento(d: CriarDocumento, agora: Date) {
    const [n] = await this.db
      .insert(documentos)
      .values({ ...d, criadoEm: agora, atualizadoEm: agora })
      .returning({ id: documentos.id });
    return (await this.documentoPorId(n!.id))!;
  }

  async atualizarDocumento(id: string, d: AtualizarDocumento, agora: Date) {
    const [n] = await this.db
      .update(documentos)
      .set({ ...d, atualizadoEm: agora })
      .where(eq(documentos.id, id))
      .returning({ id: documentos.id });
    return n ? this.documentoPorId(id) : null;
  }
}
