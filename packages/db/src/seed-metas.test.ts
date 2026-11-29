import { getTableName, type Table } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './client';
import { COMPETENCIA_METAS_SEED, METAS_SEED, aplicarSeedMetas } from './seed-metas';

function txFalso(departamentos: { id: string; codigo: string }[]) {
  const gravado: { tabela: string; linhas: Record<string, unknown>[]; conflito?: string } = {
    tabela: '',
    linhas: [],
  };
  const tx = {
    select: vi.fn(() => ({ from: () => ({ where: () => Promise.resolve(departamentos) }) })),
    insert: vi.fn((tabela: Table) => {
      gravado.tabela = getTableName(tabela);
      return {
        values: (linhas: Record<string, unknown>[]) => {
          gravado.linhas = linhas;
          return {
            onConflictDoNothing: () => {
              gravado.conflito = 'nada';
              return Promise.resolve();
            },
          };
        },
      };
    }),
  };
  return { tx: tx as unknown as Db, gravado, insert: tx.insert };
}

describe('seed de metas (simulado)', () => {
  it('padrão do grupo 300 L, R$ 1.500, R$ 1,20/km e checklist 90 %; 3 departamentos', () => {
    const padrao = METAS_SEED.find((m) => m.departamento === null)!;
    expect(padrao).toMatchObject({
      combustivelLitrosMes: 300,
      manutencaoReaisMes: 1500,
      custoKmReais: 1.2,
      checklistEmDiaPct: 90,
    });
    expect(METAS_SEED.filter((m) => m.departamento !== null)).toHaveLength(3);
    expect(new Set(METAS_SEED.map((m) => m.id)).size).toBe(METAS_SEED.length);
  });

  it('grava simulado, sem sobrescrever edição, e liga o departamento pelo código', async () => {
    const { tx, gravado } = txFalso([
      { id: 'd-serv', codigo: 'servicos' },
      { id: 'd-com', codigo: 'comercial' },
    ]);
    await aplicarSeedMetas(tx);
    expect(gravado.tabela).toBe('metas');
    expect(gravado.conflito).toBe('nada');
    // pecas não existe no banco falso: fica de fora
    expect(gravado.linhas.map((l) => l.departamentoId)).toEqual([null, 'd-serv', 'd-com']);
    expect(
      gravado.linhas.every(
        (l) =>
          l.simulado === true &&
          l.filialId === null &&
          l.competenciaInicio === COMPETENCIA_METAS_SEED,
      ),
    ).toBe(true);
  });
});
