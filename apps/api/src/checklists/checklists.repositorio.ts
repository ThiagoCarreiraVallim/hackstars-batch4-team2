import {
  checklistFotos,
  checklistFotosExigidas,
  checklistModelos,
  checklists,
  condutores,
  danos,
  eventosCartao,
  possesVeiculo,
  veiculos,
  type Db,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, type SQL } from 'drizzle-orm';
import type { EvidenciaGravada } from '../armazenamento/evidencias.schema';
import { DB } from '../core/tokens';
import { gravarKm } from '../km-registros/km';
import type {
  ChecklistResposta,
  CriarChecklist,
  DanoResposta,
  FiltrosChecklists,
  FotoResposta,
  RevisarChecklist,
} from './checklists.schema';

export interface VeiculoChecklist {
  id: string;
  placa: string;
  kmAtual: number;
  cartaoStatus: 'liberado' | 'bloqueado';
  cartaoMotivo: string | null;
}

export interface ModeloChecklist {
  id: string;
  versao: number;
  fotosExigidas: { id: string; posicao: string }[];
}

export interface FotoNova extends EvidenciaGravada {
  posicao: string;
  fotoExigidaId: string | null;
  capturadaEm: Date;
  latitude: number | null;
  longitude: number | null;
}

export type NovoChecklist = Omit<CriarChecklist, 'fotos' | 'km' | 'modeloId' | 'realizadoEm'> & {
  id: string;
  km: number;
  /** true = o km veio do condutor e vira registro de km. */
  kmInformado: boolean;
  modelo: ModeloChecklist | null;
  realizadoEm: Date;
  fotos: FotoNova[];
};

export interface EventoLiberacao {
  veiculoId: string;
  motivo: string;
  sucesso: boolean;
  respostaPrime: unknown;
}

export abstract class ChecklistsRepositorio {
  abstract veiculo(veiculoId: string): Promise<VeiculoChecklist | null>;
  /** modeloId informado ou o obrigatório ativo mais recente. */
  abstract modelo(modeloId?: string): Promise<ModeloChecklist | null>;
  abstract porId(id: string): Promise<ChecklistResposta | null>;
  abstract porIdMensagem(idMensagem: string): Promise<ChecklistResposta | null>;
  abstract ultimoDoVeiculo(veiculoId: string): Promise<ChecklistResposta | null>;
  abstract listar(filtros: FiltrosChecklists): Promise<ChecklistResposta[]>;
  abstract criar(dados: NovoChecklist, agora: Date): Promise<ChecklistResposta>;
  abstract adicionarFoto(checklistId: string, foto: FotoNova): Promise<FotoResposta>;
  abstract foto(fotoId: string): Promise<(FotoResposta & { chave: string }) | null>;
  abstract revisar(
    id: string,
    revisao: RevisarChecklist,
    revisadoPor: string,
    agora: Date,
  ): Promise<ChecklistResposta | null>;
  /** Cartão liberado no banco + evento em eventos_cartao. */
  abstract liberarCartao(evento: EventoLiberacao, agora: Date): Promise<void>;
}

const urlFoto = (id: string) => `/checklists/fotos/${id}/arquivo`;

function paraFoto(f: typeof checklistFotos.$inferSelect): FotoResposta {
  return {
    id: f.id,
    posicao: f.posicao,
    sha256: f.sha256,
    mimetype: f.mimetype,
    tamanhoBytes: f.tamanhoBytes,
    capturadaEm: f.capturadaEm,
    validacaoIa: f.validacaoIa,
    revisao: f.revisao,
    url: urlFoto(f.id),
  };
}

function paraDano(d: typeof danos.$inferSelect): DanoResposta {
  return {
    id: d.id,
    posicao: d.posicao,
    descricao: d.descricao,
    checklistFotoId: d.checklistFotoId,
    condutorId: d.condutorId,
    revisao: d.revisao,
    vistoEm: d.vistoEm,
  };
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

@Injectable()
export class ChecklistsRepositorioDrizzle extends ChecklistsRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async veiculo(veiculoId: string) {
    const [v] = await this.db
      .select({
        id: veiculos.id,
        placa: veiculos.placa,
        kmAtual: veiculos.kmAtual,
        cartaoStatus: veiculos.cartaoStatus,
        cartaoMotivo: veiculos.cartaoMotivo,
      })
      .from(veiculos)
      .where(eq(veiculos.id, veiculoId));
    return v ?? null;
  }

  async modelo(modeloId?: string) {
    const [m] = await this.db
      .select({ id: checklistModelos.id, versao: checklistModelos.versao })
      .from(checklistModelos)
      .where(
        modeloId
          ? eq(checklistModelos.id, modeloId)
          : and(eq(checklistModelos.ativo, true), eq(checklistModelos.categoria, 'obrigatorio')),
      )
      .orderBy(desc(checklistModelos.versao), asc(checklistModelos.criadoEm))
      .limit(1);
    if (!m) return null;
    const fotosExigidas = await this.db
      .select({ id: checklistFotosExigidas.id, posicao: checklistFotosExigidas.posicao })
      .from(checklistFotosExigidas)
      .where(and(eq(checklistFotosExigidas.modeloId, m.id), eq(checklistFotosExigidas.ativo, true)))
      .orderBy(asc(checklistFotosExigidas.ordem));
    return { ...m, fotosExigidas };
  }

  private async montar(
    onde: SQL | undefined,
    limite = 1,
    offset = 0,
  ): Promise<ChecklistResposta[]> {
    const linhas = await this.db
      .select({ c: checklists, placa: veiculos.placa, nome: condutores.nome })
      .from(checklists)
      .leftJoin(veiculos, eq(veiculos.id, checklists.veiculoId))
      .leftJoin(condutores, eq(condutores.id, checklists.condutorId))
      .where(onde)
      .orderBy(desc(checklists.realizadoEm))
      .limit(limite)
      .offset(offset);
    if (!linhas.length) return [];
    const ids = linhas.map((l) => l.c.id);
    const [fotos, ds] = await Promise.all([
      this.db
        .select()
        .from(checklistFotos)
        .where(inArray(checklistFotos.checklistId, ids))
        .orderBy(asc(checklistFotos.criadoEm)),
      this.db.select().from(danos).where(inArray(danos.checklistId, ids)),
    ]);
    return linhas.map(({ c, placa, nome }) => ({
      id: c.id,
      veiculoId: c.veiculoId,
      veiculoPlaca: placa,
      condutorId: c.condutorId,
      condutorNome: nome,
      modeloId: c.modeloId,
      modeloVersao: c.modeloVersao,
      realizadoEm: c.realizadoEm,
      km: c.km,
      itens: c.itens,
      itensNok: c.itensNok,
      observacoes: c.observacoes,
      origem: c.origem,
      idMensagem: c.idMensagem,
      atendimentoId: c.atendimentoId,
      revisao: c.revisao,
      revisadoPor: c.revisadoPor,
      revisadoEm: c.revisadoEm,
      revisaoObservacao: c.revisaoObservacao,
      fotos: fotos.filter((f) => f.checklistId === c.id).map(paraFoto),
      danos: ds.filter((d) => d.checklistId === c.id).map(paraDano),
    }));
  }

  async porId(id: string) {
    return (await this.montar(eq(checklists.id, id)))[0] ?? null;
  }

  async porIdMensagem(idMensagem: string) {
    return (await this.montar(eq(checklists.idMensagem, idMensagem)))[0] ?? null;
  }

  async ultimoDoVeiculo(veiculoId: string) {
    return (await this.montar(eq(checklists.veiculoId, veiculoId)))[0] ?? null;
  }

  listar(f: FiltrosChecklists) {
    return this.montar(
      and(
        f.revisao ? eq(checklists.revisao, f.revisao) : undefined,
        f.veiculoId ? eq(checklists.veiculoId, f.veiculoId) : undefined,
        f.condutorId ? eq(checklists.condutorId, f.condutorId) : undefined,
        f.desde ? gte(checklists.realizadoEm, f.desde) : undefined,
      ),
      f.limite,
      f.offset,
    );
  }

  private inserirFotos(tx: Tx | Db, checklistId: string, fotos: FotoNova[], agora: Date) {
    return tx
      .insert(checklistFotos)
      .values(
        fotos.map((f) => ({
          checklistId,
          fotoExigidaId: f.fotoExigidaId,
          posicao: f.posicao,
          chave: f.chave,
          sha256: f.sha256,
          mimetype: f.mimetype,
          tamanhoBytes: f.tamanhoBytes,
          capturadaEm: f.capturadaEm,
          latitude: f.latitude,
          longitude: f.longitude,
          criadoEm: agora,
        })),
      )
      .returning();
  }

  async criar(d: NovoChecklist, agora: Date) {
    await this.db.transaction(async (tx) => {
      await tx.insert(checklists).values({
        id: d.id,
        veiculoId: d.veiculoId,
        condutorId: d.condutorId,
        modeloId: d.modelo?.id ?? null,
        modeloVersao: d.modelo?.versao ?? null,
        realizadoEm: d.realizadoEm,
        km: d.km,
        itens: d.itens,
        itensNok: d.itensNok,
        respostas: Object.fromEntries(d.respostas.map((r) => [r.item, r.valor])),
        observacoes: d.observacoes ?? null,
        latitude: d.latitude ?? null,
        longitude: d.longitude ?? null,
        origem: d.origem,
        idMensagem: d.idMensagem ?? null,
        atendimentoId: d.atendimentoId ?? null,
        criadoEm: agora,
      });
      if (d.fotos.length) await this.inserirFotos(tx, d.id, d.fotos, agora);
      if (d.kmInformado) {
        await gravarKm(
          tx,
          {
            veiculoId: d.veiculoId,
            condutorId: d.condutorId,
            km: d.km,
            fonte: 'checklist',
            origem: d.origem,
            atendimentoId: d.atendimentoId ?? null,
          },
          agora,
        );
      }
    });
    return (await this.porId(d.id))!;
  }

  async adicionarFoto(checklistId: string, foto: FotoNova) {
    const [existente] = await this.db
      .select()
      .from(checklistFotos)
      .where(
        and(eq(checklistFotos.checklistId, checklistId), eq(checklistFotos.sha256, foto.sha256)),
      );
    if (existente) return paraFoto(existente);
    const [nova] = await this.inserirFotos(this.db, checklistId, [foto], new Date());
    return paraFoto(nova!);
  }

  async foto(fotoId: string) {
    const [f] = await this.db.select().from(checklistFotos).where(eq(checklistFotos.id, fotoId));
    return f ? { ...paraFoto(f), chave: f.chave } : null;
  }

  async revisar(id: string, r: RevisarChecklist, revisadoPor: string, agora: Date) {
    const [c] = await this.db.select().from(checklists).where(eq(checklists.id, id));
    if (!c) return null;
    await this.db.transaction(async (tx) => {
      const revisao = {
        revisao: r.situacao,
        revisadoPor,
        revisadoEm: agora,
        revisaoObservacao: r.observacao ?? null,
      };
      await tx.update(checklists).set(revisao).where(eq(checklists.id, id));
      await tx
        .update(checklistFotos)
        .set({ revisao: r.situacao, revisadoPor, revisadoEm: agora })
        .where(eq(checklistFotos.checklistId, id));
      if (r.danos.length) {
        // posse vigente quando o checklist foi feito (para atribuir o dano)
        const [posse] = await tx
          .select({ id: possesVeiculo.id })
          .from(possesVeiculo)
          .where(
            and(
              eq(possesVeiculo.veiculoId, c.veiculoId),
              lte(possesVeiculo.inicio, c.realizadoEm),
              or(isNull(possesVeiculo.fim), gte(possesVeiculo.fim, c.realizadoEm)),
            ),
          )
          .orderBy(desc(possesVeiculo.inicio))
          .limit(1);
        await tx.insert(danos).values(
          r.danos.map((d) => ({
            veiculoId: c.veiculoId,
            checklistId: id,
            checklistFotoId: d.checklistFotoId ?? null,
            posseId: posse?.id ?? null,
            condutorId: c.condutorId,
            posicao: d.posicao ?? null,
            descricao: d.descricao,
            sugeridoPorIa: false,
            vistoEm: c.realizadoEm,
            revisao: 'aprovado' as const,
            revisadoPor,
            revisadoEm: agora,
            criadoEm: agora,
            atualizadoEm: agora,
          })),
        );
      }
    });
    return this.porId(id);
  }

  async liberarCartao(e: EventoLiberacao, agora: Date) {
    await this.db.transaction(async (tx) => {
      if (e.sucesso) {
        await tx
          .update(veiculos)
          .set({
            cartaoStatus: 'liberado',
            cartaoMotivo: null,
            cartaoAtualizadoEm: agora,
            atualizadoEm: agora,
          })
          .where(eq(veiculos.id, e.veiculoId));
      }
      await tx.insert(eventosCartao).values({
        veiculoId: e.veiculoId,
        acao: 'liberar',
        motivo: e.motivo,
        origem: 'sistema',
        executadoPor: 'checklist',
        executadoEm: agora,
        sucesso: e.sucesso,
        respostaPrime: e.respostaPrime ?? null,
      });
    });
  }
}
