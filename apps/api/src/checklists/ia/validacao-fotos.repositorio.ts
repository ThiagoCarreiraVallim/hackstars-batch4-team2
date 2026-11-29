// Fila e resultado da validação das fotos por IA. A fila é a própria checklist_fotos: toda
// foto nova nasce `pendente`; o worker reserva com FOR UPDATE SKIP LOCKED (várias instâncias).
import {
  auditLog,
  checklistFotos,
  checklists,
  telefonesPessoa,
  veiculos,
  type Db,
  type ValidacaoIaDetalhe,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { DB } from '../../core/tokens';

/** Tentativas no Rekognition antes de desistir (a revisão humana decide, R10). */
export const MAXIMO_TENTATIVAS = 3;
/** Reserva mais velha que isso é de um worker que caiu: outra instância pega. */
export const RESERVA_VENCE_MS = 5 * 60_000;

export interface FotoReservada {
  id: string;
  checklistId: string;
  posicao: string;
  chave: string;
  sha256: string;
  mimetype: string;
  tamanhoBytes: number | null;
  /** Já contando esta tentativa. */
  tentativas: number;
}

export interface ContextoFoto {
  checklistId: string;
  veiculoId: string;
  condutorId: string;
  placa: string | null;
  /** km do checklist (o informado ou, sem ele, o km atual do veículo na hora). */
  km: number | null;
  /** km do checklist anterior do mesmo veículo; null = sem checklist anterior. */
  kmAnterior: number | null;
  /** Mesmo SHA-256 de outra foto deste checklist ou do checklist anterior do veículo. */
  repetida: boolean;
}

export interface ResultadoValidacao {
  situacao: 'aprovada' | 'alerta' | 'recusada';
  /** Resumo curto: mensagem do 1º motivo ou `ok`. */
  motivo: string;
  detalhe: ValidacaoIaDetalhe;
}

export interface FotoValidacao {
  id: string;
  posicao: string;
  validacaoIa: 'pendente' | 'aprovada' | 'alerta' | 'recusada';
  motivo: string | null;
  detalhe: ValidacaoIaDetalhe | null;
  validadoEm: Date | null;
  tentativas: number;
}

export interface ChecklistValidacao {
  id: string;
  veiculoId: string;
  condutorId: string;
  placa: string | null;
  /** Em ordem de envio (a última de cada posição é a que vale). */
  fotos: FotoValidacao[];
}

export abstract class ValidacaoFotosRepositorio {
  /** Reserva até `limite` fotos pendentes (não simuladas) e conta a tentativa. */
  abstract reservar(agora: Date, limite: number): Promise<FotoReservada[]>;
  abstract contexto(foto: FotoReservada): Promise<ContextoFoto | null>;
  /** Grava o resultado e a auditoria `checklist.foto_validada_ia`, numa transação. */
  abstract gravarResultado(foto: FotoReservada, r: ResultadoValidacao, agora: Date): Promise<void>;
  /** Erro do provedor: tenta de novo em `proximaEm`. */
  abstract adiar(fotoId: string, proximaEm: Date): Promise<void>;
  /**
   * A IA não vai validar (ia_indisponivel, arquivo_grande...): fica `pendente` com o código
   * no motivo, sai da fila e a revisão humana decide. Audita `checklist.foto_sem_validacao_ia`.
   */
  abstract desistir(foto: FotoReservada, codigo: string, agora: Date): Promise<void>;
  abstract checklist(id: string): Promise<ChecklistValidacao | null>;
  /** Telefone principal (E.164) da pessoa, para o aviso. */
  abstract telefonePrincipal(condutorId: string): Promise<string | null>;
}

@Injectable()
export class ValidacaoFotosRepositorioDrizzle extends ValidacaoFotosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async reservar(agora: Date, limite: number): Promise<FotoReservada[]> {
    const f = checklistFotos;
    const fila = this.db
      .select({ id: f.id })
      .from(f)
      .where(
        and(
          eq(f.validacaoIa, 'pendente'),
          eq(f.simulado, false),
          isNull(f.validacaoIaMotivo),
          lt(f.validacaoIaTentativas, MAXIMO_TENTATIVAS),
          or(isNull(f.validacaoIaProximaEm), lte(f.validacaoIaProximaEm, agora)),
          or(
            isNull(f.validacaoIaProcessandoDesde),
            lt(f.validacaoIaProcessandoDesde, new Date(agora.getTime() - RESERVA_VENCE_MS)),
          ),
        ),
      )
      .orderBy(asc(f.criadoEm))
      .limit(limite)
      .for('update', { skipLocked: true });
    const linhas = await this.db
      .update(f)
      .set({
        validacaoIaProcessandoDesde: agora,
        validacaoIaTentativas: sql`${f.validacaoIaTentativas} + 1`,
      })
      .where(inArray(f.id, fila))
      .returning();
    return linhas
      .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime())
      .map((l) => ({
        id: l.id,
        checklistId: l.checklistId,
        posicao: l.posicao,
        chave: l.chave,
        sha256: l.sha256,
        mimetype: l.mimetype,
        tamanhoBytes: l.tamanhoBytes,
        tentativas: l.validacaoIaTentativas,
      }));
  }

  async contexto(foto: FotoReservada): Promise<ContextoFoto | null> {
    const [c] = await this.db
      .select({
        id: checklists.id,
        veiculoId: checklists.veiculoId,
        condutorId: checklists.condutorId,
        km: checklists.km,
        realizadoEm: checklists.realizadoEm,
        placa: veiculos.placa,
      })
      .from(checklists)
      .leftJoin(veiculos, eq(veiculos.id, checklists.veiculoId))
      .where(eq(checklists.id, foto.checklistId));
    if (!c) return null;
    const [anterior] = await this.db
      .select({ id: checklists.id, km: checklists.km })
      .from(checklists)
      .where(
        and(
          eq(checklists.veiculoId, c.veiculoId),
          ne(checklists.id, c.id),
          lt(checklists.realizadoEm, c.realizadoEm),
        ),
      )
      .orderBy(desc(checklists.realizadoEm))
      .limit(1);
    const [igual] = await this.db
      .select({ id: checklistFotos.id })
      .from(checklistFotos)
      .where(
        and(
          eq(checklistFotos.sha256, foto.sha256),
          ne(checklistFotos.id, foto.id),
          inArray(checklistFotos.checklistId, anterior ? [c.id, anterior.id] : [c.id]),
        ),
      )
      .limit(1);
    return {
      checklistId: c.id,
      veiculoId: c.veiculoId,
      condutorId: c.condutorId,
      placa: c.placa,
      km: c.km,
      kmAnterior: anterior?.km ?? null,
      repetida: Boolean(igual),
    };
  }

  async gravarResultado(foto: FotoReservada, r: ResultadoValidacao, agora: Date) {
    await this.db.transaction(async (tx) => {
      await tx
        .update(checklistFotos)
        .set({
          validacaoIa: r.situacao,
          validacaoIaMotivo: r.motivo,
          validacaoIaDetalhe: r.detalhe,
          validacaoIaEm: agora,
          validacaoIaProcessandoDesde: null,
          validacaoIaProximaEm: null,
        })
        .where(eq(checklistFotos.id, foto.id));
      await tx.insert(auditLog).values({
        atorId: 'sistema',
        acao: 'checklist.foto_validada_ia',
        entidade: 'checklist',
        entidadeId: foto.checklistId,
        origem: 'sistema',
        dados: {
          fotoId: foto.id,
          checklistId: foto.checklistId,
          situacao: r.situacao,
          codigos: r.detalhe.motivos.map((m) => m.codigo),
          kmLido: r.detalhe.km_lido,
        },
      });
    });
  }

  async adiar(fotoId: string, proximaEm: Date) {
    await this.db
      .update(checklistFotos)
      .set({ validacaoIaProximaEm: proximaEm, validacaoIaProcessandoDesde: null })
      .where(eq(checklistFotos.id, fotoId));
  }

  async desistir(foto: FotoReservada, codigo: string, agora: Date) {
    await this.db.transaction(async (tx) => {
      await tx
        .update(checklistFotos)
        .set({
          validacaoIaMotivo: codigo,
          validacaoIaProcessandoDesde: null,
          validacaoIaProximaEm: null,
          validacaoIaEm: agora,
        })
        .where(eq(checklistFotos.id, foto.id));
      await tx.insert(auditLog).values({
        atorId: 'sistema',
        acao: 'checklist.foto_sem_validacao_ia',
        entidade: 'checklist',
        entidadeId: foto.checklistId,
        origem: 'sistema',
        dados: {
          fotoId: foto.id,
          checklistId: foto.checklistId,
          codigo,
          tentativas: foto.tentativas,
        },
      });
    });
  }

  async checklist(id: string): Promise<ChecklistValidacao | null> {
    const [c] = await this.db
      .select({
        id: checklists.id,
        veiculoId: checklists.veiculoId,
        condutorId: checklists.condutorId,
        placa: veiculos.placa,
      })
      .from(checklists)
      .leftJoin(veiculos, eq(veiculos.id, checklists.veiculoId))
      .where(eq(checklists.id, id));
    if (!c) return null;
    const fotos = await this.db
      .select({
        id: checklistFotos.id,
        posicao: checklistFotos.posicao,
        validacaoIa: checklistFotos.validacaoIa,
        motivo: checklistFotos.validacaoIaMotivo,
        detalhe: checklistFotos.validacaoIaDetalhe,
        validadoEm: checklistFotos.validacaoIaEm,
        tentativas: checklistFotos.validacaoIaTentativas,
      })
      .from(checklistFotos)
      .where(eq(checklistFotos.checklistId, id))
      .orderBy(asc(checklistFotos.criadoEm), asc(checklistFotos.id));
    return { ...c, fotos };
  }

  async telefonePrincipal(condutorId: string) {
    const [t] = await this.db
      .select({ telefone: telefonesPessoa.telefone })
      .from(telefonesPessoa)
      .where(and(eq(telefonesPessoa.condutorId, condutorId), eq(telefonesPessoa.principal, true)));
    return t?.telefone ?? null;
  }
}
