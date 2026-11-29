import { getTableName, type Table } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import type { Db } from './client';
import {
  BLOCO_PERGUNTAS_ID,
  PERGUNTAS_C1,
  aplicarPerguntasChecklist,
  gerarPerguntasChecklist,
} from './seed-checklist-perguntas';
import { MODELO_C1_ID } from './seed-checklist';

describe('gerarPerguntasChecklist', () => {
  it('4 perguntas sim_nao no C1, cada uma com regra abrir_chamado', () => {
    const { bloco, itens, regras } = gerarPerguntasChecklist();
    expect(bloco).toMatchObject({ id: BLOCO_PERGUNTAS_ID, modeloId: MODELO_C1_ID, simulado: true });
    expect(itens.map((i) => i.codigo)).toEqual([
      'barulho_defeito',
      'luz_alerta',
      'pneus_bom_estado',
      'dano_lataria',
    ]);
    expect(itens.every((i) => i.tipo === 'sim_nao' && i.blocoId === BLOCO_PERGUNTAS_ID)).toBe(true);
    expect(new Set(itens.map((i) => i.id)).size).toBe(PERGUNTAS_C1.length);
    expect(regras).toContainEqual({
      se: { item: 'pneus_bom_estado', resposta: 'nao' },
      entao: 'abrir_chamado',
      alvo: 'Pneu',
    });
    expect(regras.filter((r) => r.entao === 'abrir_chamado')).toHaveLength(4);
  });
});

describe('aplicarPerguntasChecklist', () => {
  it('insere com ON CONFLICT e acrescenta só as regras que faltam', async () => {
    const chamadas: string[] = [];
    let sqlRegras = '';
    const tx = {
      insert: (t: Table) => ({
        values: () => ({
          onConflictDoNothing: () => {
            chamadas.push(`insert ${getTableName(t)}`);
            return Promise.resolve();
          },
        }),
      }),
      update: (t: Table) => ({
        set: (v: { regras: Parameters<PgDialect['sqlToQuery']>[0] }) => {
          sqlRegras = new PgDialect().sqlToQuery(v.regras).sql;
          return {
            where: () => {
              chamadas.push(`update ${getTableName(t)}`);
              return Promise.resolve();
            },
          };
        },
      }),
    };
    await aplicarPerguntasChecklist(tx as unknown as Db);
    expect(chamadas).toEqual([
      'insert checklist_blocos',
      'insert checklist_itens',
      'update checklist_modelos',
    ]);
    expect(sqlRegras).toContain('jsonb_array_elements');
    expect(sqlRegras).toContain('@> jsonb_build_array(n.regra)');
  });
});
