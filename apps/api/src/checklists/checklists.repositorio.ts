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
import { and, asc, desc, eq, gte, inArray, isNull, lte, ne, or, type SQL } from 'drizzle-orm';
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
  filialId: string;
  departamentoId: string | null;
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

export type NovoChecklist = Omit<
  CriarChecklist,
  'fotos' | 'km' | 'modeloId' | 'realizadoEm' | 'preValidacoesReprovadas'
> & {
  id: string;
  km: number;
  /** true = o km veio do condutor e vira registro de km. */
  kmInformado: boolean;
  modelo: ModeloChecklist | null;
  realizadoEm: Date;
  fotos: FotoNova[];
  /** F04/C2: decidido por `decidirRecebimento` com a hora do servidor. */
  prazoSituacao: 'no_prazo' | 'em_aprovacao';
  aprovacaoAte: Date | null;
};

/** Bloqueio ou liberação do cartão (Prime ou só no banco), gravado em eventos_cartao. */
export interface EventoCartao {
  veiculoId: string;
  acao: 'bloquear' | 'liberar';
  motivo: string;
  sucesso: boolean;
  respostaPrime: unknown;
  /** `sub` do Logto, 'servico' ou 'sistema'. */
  executadoPor: string;
}

/** Entregas do veículo que contam para o prazo semanal e o checklist em aprovação. */
export interface HistoricoSemanal {
  entreguesEm: Date[];
  pendente?: { checklistId: string; enviadoEm: Date; aprovacaoAte: Date };
}

export interface Aprovacao {
  prazoSituacao: 'aprovado_gestor' | 'aprovado_automatico';
  aprovadoPor: string;
  agora: Date;
}

export interface Recusa {
  recusadoPor: string;
  motivo: string;
  agora: Date;
}

/** prazo_situacao que conta como entregue. */
export const SITUACOES_ENTREGUE = ['no_prazo', 'aprovado_automatico', 'aprovado_gestor'] as const;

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
  /** Entregas com `criado_em >= desde` e o checklist em aprovação mais recente. */
  abstract historicoSemanal(veiculoId: string, desde: Date): Promise<HistoricoSemanal>;
  /** `em_aprovacao` para aprovado. false = já não estava em aprovação (outro aprovou antes). */
  abstract aprovar(id: string, aprovacao: Aprovacao): Promise<boolean>;
  /** Invalida (prazo_situacao `recusado`); false = já estava recusado. Nunca apaga. */
  abstract recusar(id: string, recusa: Recusa): Promise<boolean>;
  /** Evento em eventos_cartao; com sucesso, o cartão do veículo muda junto. */
  abstract registrarEventoCartao(evento: EventoCartao, agora: Date): Promise<void>;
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
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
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
      prazoSituacao: c.prazoSituacao,
      aprovacaoAte: c.aprovacaoAte,
      aprovadoEm: c.aprovadoEm,
      aprovadoPor: c.aprovadoPor,
      recusadoEm: c.recusadoEm,
      recusadoPor: c.recusadoPor,
      motivoRecusa: c.motivoRecusa,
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
    // recusado pela gestão não é "último checklist" (fica só no histórico)
    return (
      (
        await this.montar(
          and(eq(checklists.veiculoId, veiculoId), ne(checklists.prazoSituacao, 'recusado')),
        )
      )[0] ?? null
    );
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
        prazoSituacao: d.prazoSituacao,
        aprovacaoAte: d.aprovacaoAte,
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

  async historicoSemanal(veiculoId: string, desde: Date): Promise<HistoricoSemanal> {
    const linhas = await this.db
      .select({
        id: checklists.id,
        criadoEm: checklists.criadoEm,
        prazoSituacao: checklists.prazoSituacao,
        aprovacaoAte: checklists.aprovacaoAte,
      })
      .from(checklists)
      .where(
        and(
          eq(checklists.veiculoId, veiculoId),
          or(
            and(
              gte(checklists.criadoEm, desde),
              inArray(checklists.prazoSituacao, [...SITUACOES_ENTREGUE]),
            ),
            eq(checklists.prazoSituacao, 'em_aprovacao'),
          ),
        ),
      )
      .orderBy(desc(checklists.criadoEm));
    const pendente = linhas.find((l) => l.prazoSituacao === 'em_aprovacao' && l.aprovacaoAte);
    return {
      entreguesEm: linhas.filter((l) => l.prazoSituacao !== 'em_aprovacao').map((l) => l.criadoEm),
      ...(pendente
        ? {
            pendente: {
              checklistId: pendente.id,
              enviadoEm: pendente.criadoEm,
              aprovacaoAte: pendente.aprovacaoAte!,
            },
          }
        : {}),
    };
  }

  async aprovar(id: string, a: Aprovacao) {
    const linhas = await this.db
      .update(checklists)
      .set({ prazoSituacao: a.prazoSituacao, aprovadoEm: a.agora, aprovadoPor: a.aprovadoPor })
      .where(and(eq(checklists.id, id), eq(checklists.prazoSituacao, 'em_aprovacao')))
      .returning({ id: checklists.id });
    return linhas.length > 0;
  }

  async recusar(id: string, r: Recusa) {
    const linhas = await this.db
      .update(checklists)
      .set({
        prazoSituacao: 'recusado',
        recusadoEm: r.agora,
        recusadoPor: r.recusadoPor,
        motivoRecusa: r.motivo,
        // a revisão R10 acompanha: painel e metas já ignoram `revisao = recusado`
        revisao: 'recusado',
        revisadoPor: r.recusadoPor,
        revisadoEm: r.agora,
        revisaoObservacao: r.motivo,
      })
      .where(and(eq(checklists.id, id), ne(checklists.prazoSituacao, 'recusado')))
      .returning({ id: checklists.id });
    return linhas.length > 0;
  }

  async registrarEventoCartao(e: EventoCartao, agora: Date) {
    await this.db.transaction(async (tx) => {
      if (e.sucesso) {
        const bloquear = e.acao === 'bloquear';
        await tx
          .update(veiculos)
          .set({
            cartaoStatus: bloquear ? 'bloqueado' : 'liberado',
            cartaoMotivo: bloquear ? e.motivo : null,
            cartaoAtualizadoEm: agora,
            atualizadoEm: agora,
          })
          .where(eq(veiculos.id, e.veiculoId));
      }
      await tx.insert(eventosCartao).values({
        veiculoId: e.veiculoId,
        acao: e.acao,
        motivo: e.motivo,
        origem: 'sistema',
        executadoPor: e.executadoPor,
        executadoEm: agora,
        sucesso: e.sucesso,
        respostaPrime: e.respostaPrime ?? null,
      });
    });
  }
}
