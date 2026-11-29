// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { UsuariosRepositorioDrizzle } from '../auth/usuarios.repositorio';
import { EscopoRepositorioDrizzle } from './escopo.repositorio';

describeComBanco('EscopoRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new EscopoRepositorioDrizzle(conexao.db);
  const usuarios = new UsuariosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('define os setores do gestor, lista e substitui o conjunto', async () => {
    const [filial] = await repo.filiais();
    const deptos = await repo.departamentos();
    expect(deptos.length).toBeGreaterThan(1);
    const logtoId = `teste-${sufixo()}`;
    const u = await usuarios.salvarDoLogto({
      logtoId,
      nome: 'Gestor Teste',
      papel: 'condutor',
      papeisLogto: ['condutor', 'gestor_filial'],
      filialId: filial!.id,
    });
    expect(await repo.usuarioPorLogtoId(logtoId)).toMatchObject({ id: u.id });

    await repo.definirSetores(u.id, [deptos[0]!.id, deptos[1]!.id], 'teste');
    await repo.definirSetores(u.id, [deptos[1]!.id], 'teste');
    expect((await repo.setoresDoUsuario(u.id)).map((s) => s.id)).toEqual([deptos[1]!.id]);
    expect(await usuarios.departamentosDoUsuario(u.id)).toEqual([deptos[1]!.id]);

    const gestores = await repo.gestoresFilial(filial!.id);
    const eu = gestores.find((g) => g.logtoId === logtoId)!;
    expect(eu).toMatchObject({
      filial: { id: filial!.id },
      departamentos: [{ id: deptos[1]!.id }],
    });

    expect(await repo.departamentosPorIds([deptos[0]!.id])).toHaveLength(1);
    expect(await repo.departamentosPorIds([])).toEqual([]);
    expect(await repo.filiais([])).toEqual([]);
    expect(await repo.departamentos([deptos[0]!.id])).toEqual([deptos[0]]);
  });
});
