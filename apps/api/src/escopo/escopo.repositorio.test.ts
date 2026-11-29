// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { departamentos } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { UsuariosRepositorioDrizzle } from '../auth/usuarios.repositorio';
import { EscopoRepositorioDrizzle } from './escopo.repositorio';

describeComBanco('EscopoRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new EscopoRepositorioDrizzle(conexao.db);
  const usuarios = new UsuariosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('substitui os setores do gestor e lista na tela de gestores', async () => {
    const logtoId = `teste-${sufixo()}`;
    const u = await usuarios.salvarDoLogto({
      logtoId,
      nome: 'Gestor teste',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
    });
    const [servicos] = await conexao.db
      .select({ id: departamentos.id })
      .from(departamentos)
      .where(eq(departamentos.codigo, 'servicos'));
    const [pecas] = await conexao.db
      .select({ id: departamentos.id })
      .from(departamentos)
      .where(eq(departamentos.codigo, 'pecas'));

    await repo.substituirSetores(u.id, [servicos!.id, pecas!.id], 'teste');
    expect((await repo.setoresDoUsuario(u.id)).map((s) => s.id).sort()).toEqual(
      [servicos!.id, pecas!.id].sort(),
    );
    await repo.substituirSetores(u.id, [servicos!.id], 'teste');
    expect((await repo.setoresDoUsuario(u.id)).map((s) => s.id)).toEqual([servicos!.id]);

    const gestor = (await repo.gestoresFilial()).find((g) => g.logtoId === logtoId);
    expect(gestor).toMatchObject({ nome: 'Gestor teste', filial: null });
    expect(gestor!.departamentos.map((d) => d.id)).toEqual([servicos!.id]);
    expect((await repo.usuarioPorLogtoId(logtoId))?.papeisLogto).toEqual(['gestor_filial']);
    expect(await repo.usuarioPorLogtoId('nao-existe')).toBeNull();
  });

  it('busca departamentos por id e monta as opções dos filtros', async () => {
    expect(await repo.departamentosPorIds([])).toEqual([]);
    const todos = await repo.opcoesDepartamentos();
    expect(todos.map((d) => d.nome)).toContain('Serviços');
    expect(await repo.opcoesDepartamentos([])).toEqual([]);
    expect(await repo.opcoesFiliais([])).toEqual([]);
    const filiais = await repo.opcoesFiliais();
    expect(filiais.length).toBeGreaterThan(0);
    expect(await repo.opcoesFiliais([filiais[0]!.id])).toEqual([filiais[0]]);
    const achados = await repo.departamentosPorIds([todos[0]!.id]);
    expect(achados).toHaveLength(1);
  });
});
