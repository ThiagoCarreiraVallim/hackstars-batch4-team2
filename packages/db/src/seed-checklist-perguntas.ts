// Perguntas Sim/Não da semana no modelo C1 (F03, issue #54), iguais ao protótipo. Cada uma
// tem uma regra `abrir_chamado`: a resposta "problema" abre chamado da categoria (`alvo`).
// Idempotente: itens com id fixo (ON CONFLICT) e regras só acrescentadas se faltarem.
import { eq, sql } from 'drizzle-orm';
import type { Db } from './client';
import { checklistBlocos, checklistItens, checklistModelos, type RegraChecklist } from './schema';
import { MODELO_C1_ID } from './seed-checklist';

export const BLOCO_PERGUNTAS_ID = '7d000000-0000-4000-8000-000000000100';

/** [codigo, pergunta, resposta que é problema, categoria do chamado] */
export const PERGUNTAS_C1: [
  codigo: string,
  rotulo: string,
  problema: 'sim' | 'nao',
  categoria: string,
][] = [
  ['barulho_defeito', 'Algum barulho ou defeito?', 'sim', 'Motor'],
  ['luz_alerta', 'Luz de alerta acesa no painel?', 'sim', 'Luz de alerta'],
  ['pneus_bom_estado', 'Pneus em bom estado?', 'nao', 'Pneu'],
  ['dano_lataria', 'Algum dano novo na lataria?', 'sim', 'Lataria'],
];

export function gerarPerguntasChecklist() {
  const bloco: typeof checklistBlocos.$inferInsert = {
    id: BLOCO_PERGUNTAS_ID,
    modeloId: MODELO_C1_ID,
    titulo: 'Perguntas da semana',
    ordem: 0,
    simulado: true,
  };
  const itens: (typeof checklistItens.$inferInsert)[] = PERGUNTAS_C1.map(([codigo, rotulo], i) => ({
    id: `7e000000-0000-4000-8000-${String(901 + i).padStart(12, '0')}`,
    blocoId: BLOCO_PERGUNTAS_ID,
    codigo,
    rotulo,
    tipo: 'sim_nao',
    obrigatorio: true,
    ordem: i + 1,
    simulado: true,
  }));
  const regras: RegraChecklist[] = PERGUNTAS_C1.map(([codigo, , problema, categoria]) => ({
    se: { item: codigo, resposta: problema },
    entao: 'abrir_chamado',
    alvo: categoria,
  }));
  return { bloco, itens, regras };
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Grava bloco, itens e regras no C1 (chamado de seed-aplicar.ts). */
export async function aplicarPerguntasChecklist(tx: Tx | Db): Promise<void> {
  const { bloco, itens, regras } = gerarPerguntasChecklist();
  await tx.insert(checklistBlocos).values(bloco).onConflictDoNothing();
  await tx.insert(checklistItens).values(itens).onConflictDoNothing();
  // acrescenta só as regras que ainda não estão no jsonb (rodar de novo não duplica)
  await tx
    .update(checklistModelos)
    .set({
      regras: sql`${checklistModelos.regras} || coalesce((
        select jsonb_agg(n.regra) from jsonb_array_elements(${JSON.stringify(regras)}::jsonb) as n(regra)
        where not (${checklistModelos.regras} @> jsonb_build_array(n.regra))
      ), '[]'::jsonb)`,
    })
    .where(eq(checklistModelos.id, MODELO_C1_ID));
}
