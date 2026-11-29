// Modelo de checklist vigente, completo (fotos, perguntas Sim/Não e itens OK/NOK), para o
// PWA montar os passos e para abrir chamados a partir das respostas (F03, issue #54).
import {
  checklistBlocos,
  checklistFotosExigidas,
  checklistItens,
  checklistModelos,
  type Db,
  type RegraChecklist,
} from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import { DB } from '../core/tokens';

export interface FotoDoModelo {
  /** checklist_fotos_exigidas.id (foto_exigida_id da pré-validação, #86). */
  id: string;
  posicao: string;
  rotulo: string;
  instrucao: string;
  obrigatoria: boolean;
  ordem: number;
}

export interface PerguntaDoModelo {
  codigo: string;
  rotulo: string;
  /** Resposta que indica problema. */
  problemaQuando: 'sim' | 'nao';
  abreChamado: boolean;
  categoriaChamado: string | null;
}

export interface ItemDoModelo {
  codigo: string;
  rotulo: string;
  bloco: string;
}

export interface ModeloVigente {
  id: string;
  versao: number;
  nome: string;
  fotos: FotoDoModelo[];
  perguntas: PerguntaDoModelo[];
  itens: ItemDoModelo[];
}

export interface LinhaItem {
  codigo: string;
  rotulo: string;
  tipo: string;
  bloco: string;
}

/** Junta itens e regras: `sim_nao` vira pergunta (com a regra `abrir_chamado`), `ok_nok` vira item. */
export function montarModeloVigente(
  modelo: { id: string; versao: number; nome: string; regras: RegraChecklist[] },
  fotos: FotoDoModelo[],
  itens: LinhaItem[],
): ModeloVigente {
  const perguntas = itens
    .filter((i) => i.tipo === 'sim_nao')
    .map((i): PerguntaDoModelo => {
      const regra = modelo.regras.find(
        (r) => r.entao === 'abrir_chamado' && r.se.item === i.codigo,
      );
      return {
        codigo: i.codigo,
        rotulo: i.rotulo,
        problemaQuando: regra?.se.resposta === 'nao' ? 'nao' : 'sim',
        abreChamado: Boolean(regra?.alvo),
        categoriaChamado: regra?.alvo ?? null,
      };
    });
  return {
    id: modelo.id,
    versao: modelo.versao,
    nome: modelo.nome,
    fotos: [...fotos].sort((a, b) => a.ordem - b.ordem),
    perguntas,
    itens: itens
      .filter((i) => i.tipo === 'ok_nok')
      .map(({ codigo, rotulo, bloco }) => ({ codigo, rotulo, bloco })),
  };
}

export abstract class ChecklistModelosRepositorio {
  /** modeloId informado ou o obrigatório ativo mais recente (mesma regra de ChecklistsRepositorio.modelo). */
  abstract vigente(modeloId?: string): Promise<ModeloVigente | null>;
}

@Injectable()
export class ChecklistModelosRepositorioDrizzle extends ChecklistModelosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async vigente(modeloId?: string) {
    const [m] = await this.db
      .select({
        id: checklistModelos.id,
        versao: checklistModelos.versao,
        nome: checklistModelos.nome,
        regras: checklistModelos.regras,
      })
      .from(checklistModelos)
      .where(
        modeloId
          ? eq(checklistModelos.id, modeloId)
          : and(eq(checklistModelos.ativo, true), eq(checklistModelos.categoria, 'obrigatorio')),
      )
      .orderBy(desc(checklistModelos.versao), asc(checklistModelos.criadoEm))
      .limit(1);
    if (!m) return null;
    const [fotos, itens] = await Promise.all([
      this.db
        .select({
          id: checklistFotosExigidas.id,
          posicao: checklistFotosExigidas.posicao,
          rotulo: checklistFotosExigidas.rotulo,
          instrucao: checklistFotosExigidas.instrucao,
          obrigatoria: checklistFotosExigidas.obrigatoria,
          ordem: checklistFotosExigidas.ordem,
        })
        .from(checklistFotosExigidas)
        .where(
          and(eq(checklistFotosExigidas.modeloId, m.id), eq(checklistFotosExigidas.ativo, true)),
        )
        .orderBy(asc(checklistFotosExigidas.ordem)),
      this.db
        .select({
          codigo: checklistItens.codigo,
          rotulo: checklistItens.rotulo,
          tipo: checklistItens.tipo,
          bloco: checklistBlocos.titulo,
        })
        .from(checklistItens)
        .innerJoin(checklistBlocos, eq(checklistBlocos.id, checklistItens.blocoId))
        .where(
          and(
            eq(checklistBlocos.modeloId, m.id),
            eq(checklistBlocos.ativo, true),
            eq(checklistItens.ativo, true),
          ),
        )
        .orderBy(asc(checklistBlocos.ordem), asc(checklistItens.ordem)),
    ]);
    return montarModeloVigente(m, fotos, itens);
  }
}
