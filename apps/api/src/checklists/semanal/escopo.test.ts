import { condutores, departamentos, usuarioDepartamentos, type Db } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../../__fixtures__/banco';
import { escopoDaSessao } from '../../auth/escopo';
import { UsuariosRepositorioDrizzle } from '../../auth/usuarios.repositorio';
import { SERVICO } from '../../auth/usuario-atual';
import { criarEscopo } from './escopo';

/** Db falso: a cadeia select → from → innerJoin → where devolve `linhas`. */
function dbFalso(linhas: { id: string }[]) {
  const where = vi.fn().mockResolvedValue(linhas);
  const cadeia = { from: () => cadeia, innerJoin: () => cadeia, where };
  return { db: { select: () => cadeia } as unknown as Db, where };
}

describe('criarEscopo (C4)', () => {
  it('usa o escopoDaSessao real', () => {
    const porta = criarEscopo(dbFalso([]).db);
    expect(porta.escopoDaSessao).toBe(escopoDaSessao);
    expect(porta.escopoDaSessao(SERVICO)).toEqual({});
  });

  it('setores do gestor sem repetição; sem setor = sem restrição', async () => {
    const { db } = dbFalso([{ id: 'd1' }, { id: 'd2' }, { id: 'd1' }]);
    expect(await criarEscopo(db).departamentosDoGestor('p1')).toEqual(['d1', 'd2']);
    expect(await criarEscopo(dbFalso([]).db).departamentosDoGestor('p1')).toBeUndefined();
  });
});

describeComBanco('criarEscopo (Postgres real)', () => {
  const conexao = conectarTeste();
  afterAll(() => conexao.sql.end());

  it('lê os setores pelo login vinculado à pessoa', async () => {
    const { db } = conexao;
    const [pessoa] = await db
      .select({ id: condutores.id, filialId: condutores.filialId })
      .from(condutores)
      .limit(1);
    const deptos = await db.select({ id: departamentos.id }).from(departamentos).limit(2);
    const u = await new UsuariosRepositorioDrizzle(db).salvarDoLogto({
      logtoId: `teste-${sufixo()}`,
      nome: 'Gestor Teste',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: pessoa!.filialId,
      condutorId: pessoa!.id,
    });
    const porta = criarEscopo(db);
    try {
      await db
        .insert(usuarioDepartamentos)
        .values(deptos.map((d) => ({ usuarioId: u.id, departamentoId: d.id })));
      expect((await porta.departamentosDoGestor(pessoa!.id))?.sort()).toEqual(
        expect.arrayContaining(deptos.map((d) => d.id)),
      );
    } finally {
      await db.delete(usuarioDepartamentos).where(eq(usuarioDepartamentos.usuarioId, u.id));
    }
  });
});
