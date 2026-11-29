// Leitura completa de uma versão do modelo de checklist (com o que está desligado), histórico
// de versões e a gravação da versão nova numa transação (com a auditoria na mesma transação).
import {
  auditLog,
  checklistBlocos,
  checklistFotosExigidas,
  checklistItens,
  checklistModelos,
  type Db,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { EventoAuditoria } from '../core/auditoria.service';
import { DB } from '../core/tokens';
import type { VersaoModelo } from './checklist-versoes.schema';
import type { ModeloCompleto, PlanoVersao } from './versionamento';

export const ACAO_VERSIONADO = 'checklist_modelo.versionado';
export const RESUMO_VERSAO_INICIAL = 'Versão inicial do checklist.';

export abstract class ChecklistVersoesRepositorio {
  /** O obrigatório ativo de versão maior (mesma regra de GET /checklist-modelos/vigente). */
  abstract vigente(): Promise<ModeloCompleto | null>;
  abstract porId(id: string): Promise<ModeloCompleto | null>;
  /** Versões do código, da mais nova para a mais antiga. */
  abstract versoes(codigo: string): Promise<VersaoModelo[]>;
  /** `conflito` = a versão base não é mais a ativa (outra pessoa gravou antes). */
  abstract criarVersao(
    plano: PlanoVersao,
    auditoria: EventoAuditoria,
  ): Promise<'criada' | 'conflito'>;
}

/** Nome de quem gravou (usuarios.nome pelo `sub`); nomes por extenso: subconsulta sem join. */
const nomeDoAutor = sql<
  string | null
>`(select "u"."nome" from "usuarios" as "u" where "u"."logto_id" = "checklist_modelos"."atualizado_por" limit 1)`;

@Injectable()
export class ChecklistVersoesRepositorioDrizzle extends ChecklistVersoesRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private colunasModelo() {
    return {
      id: checklistModelos.id,
      codigo: checklistModelos.codigo,
      nome: checklistModelos.nome,
      descricao: checklistModelos.descricao,
      categoria: checklistModelos.categoria,
      obrigatorio: checklistModelos.obrigatorio,
      periodicidadeDias: checklistModelos.periodicidadeDias,
      toleranciaHoras: checklistModelos.toleranciaHoras,
      versao: checklistModelos.versao,
      ativo: checklistModelos.ativo,
      regras: checklistModelos.regras,
      atualizadoPor: checklistModelos.atualizadoPor,
      atualizadoPorNome: nomeDoAutor,
      criadoEm: checklistModelos.criadoEm,
    };
  }

  async vigente() {
    const [m] = await this.db
      .select({ id: checklistModelos.id })
      .from(checklistModelos)
      .where(and(eq(checklistModelos.ativo, true), eq(checklistModelos.categoria, 'obrigatorio')))
      .orderBy(desc(checklistModelos.versao), asc(checklistModelos.criadoEm))
      .limit(1);
    return m ? this.porId(m.id) : null;
  }

  async porId(id: string): Promise<ModeloCompleto | null> {
    const [m] = await this.db
      .select(this.colunasModelo())
      .from(checklistModelos)
      .where(eq(checklistModelos.id, id));
    if (!m) return null;
    const [blocos, itens, fotos] = await Promise.all([
      this.db
        .select({
          id: checklistBlocos.id,
          titulo: checklistBlocos.titulo,
          ordem: checklistBlocos.ordem,
          ativo: checklistBlocos.ativo,
        })
        .from(checklistBlocos)
        .where(eq(checklistBlocos.modeloId, id))
        .orderBy(asc(checklistBlocos.ordem)),
      this.db
        .select({
          id: checklistItens.id,
          blocoId: checklistItens.blocoId,
          codigo: checklistItens.codigo,
          rotulo: checklistItens.rotulo,
          tipo: checklistItens.tipo,
          obrigatorio: checklistItens.obrigatorio,
          opcoes: checklistItens.opcoes,
          ordem: checklistItens.ordem,
          ativo: checklistItens.ativo,
        })
        .from(checklistItens)
        .innerJoin(checklistBlocos, eq(checklistBlocos.id, checklistItens.blocoId))
        .where(eq(checklistBlocos.modeloId, id))
        .orderBy(asc(checklistItens.ordem)),
      this.db
        .select({
          id: checklistFotosExigidas.id,
          posicao: checklistFotosExigidas.posicao,
          rotulo: checklistFotosExigidas.rotulo,
          instrucao: checklistFotosExigidas.instrucao,
          fotosModelo: checklistFotosExigidas.fotosModelo,
          obrigatoria: checklistFotosExigidas.obrigatoria,
          ordem: checklistFotosExigidas.ordem,
          ativo: checklistFotosExigidas.ativo,
        })
        .from(checklistFotosExigidas)
        .where(eq(checklistFotosExigidas.modeloId, id))
        .orderBy(asc(checklistFotosExigidas.ordem)),
    ]);
    return { ...m, blocos, itens, fotos };
  }

  async versoes(codigo: string): Promise<VersaoModelo[]> {
    const linhas = await this.db
      .select({
        id: checklistModelos.id,
        versao: checklistModelos.versao,
        ativo: checklistModelos.ativo,
        atualizadoEm: checklistModelos.criadoEm,
        atualizadoPor: checklistModelos.atualizadoPor,
        atualizadoPorNome: nomeDoAutor,
      })
      .from(checklistModelos)
      .where(eq(checklistModelos.codigo, codigo))
      .orderBy(desc(checklistModelos.versao));
    if (!linhas.length) return [];
    const eventos = await this.db
      .select({ entidadeId: auditLog.entidadeId, dados: auditLog.dados })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.acao, ACAO_VERSIONADO),
          inArray(
            auditLog.entidadeId,
            linhas.map((l) => l.id),
          ),
        ),
      );
    const resumos = new Map(
      eventos.map((e) => [e.entidadeId, (e.dados as { resumo?: unknown } | null)?.resumo]),
    );
    return linhas.map((l) => {
      const resumo = resumos.get(l.id);
      return {
        ...l,
        resumo:
          Array.isArray(resumo) && resumo.every((r) => typeof r === 'string')
            ? resumo
            : [RESUMO_VERSAO_INICIAL],
      };
    });
  }

  async criarVersao(plano: PlanoVersao, auditoria: EventoAuditoria) {
    return this.db.transaction(async (tx) => {
      // trava a versão base: duas gravações ao mesmo tempo não criam a mesma versão
      const [base] = await tx
        .select({ ativo: checklistModelos.ativo, versao: checklistModelos.versao })
        .from(checklistModelos)
        .where(eq(checklistModelos.id, plano.anteriorId))
        .for('update');
      if (!base?.ativo || base.versao !== plano.versaoBase) return 'conflito' as const;
      const agora = plano.modelo.criadoEm ?? new Date();
      await tx
        .update(checklistModelos)
        .set({ ativo: false, atualizadoEm: agora })
        .where(
          and(
            eq(checklistModelos.codigo, plano.modelo.codigo),
            eq(checklistModelos.ativo, true),
            ne(checklistModelos.id, plano.modelo.id),
          ),
        );
      await tx.insert(checklistModelos).values(plano.modelo);
      if (plano.blocos.length) await tx.insert(checklistBlocos).values(plano.blocos);
      if (plano.itens.length) await tx.insert(checklistItens).values(plano.itens);
      if (plano.fotos.length) await tx.insert(checklistFotosExigidas).values(plano.fotos);
      await tx.insert(auditLog).values({
        atorId: auditoria.atorId,
        acao: auditoria.acao,
        entidade: auditoria.entidade,
        entidadeId: auditoria.entidadeId ?? null,
        origem: auditoria.origem ?? 'api',
        dados: auditoria.dados ?? null,
      });
      return 'criada' as const;
    });
  }
}
