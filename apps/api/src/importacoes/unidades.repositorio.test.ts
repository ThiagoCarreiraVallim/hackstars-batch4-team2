// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { UnidadesRepositorioDrizzle } from './unidades.repositorio';

describeComBanco('UnidadesRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new UnidadesRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('aplica a cidade em todas as filiais com o mesmo código de unidade', async () => {
    const s = sufixo().toUpperCase();
    const codigo = `U${s}01`;
    const empresas = await conexao.sql`select id from empresas order by codigo limit 2`;
    const criadas = [];
    for (const [i, e] of empresas.entries()) {
      const [f] = await conexao.sql`
        insert into filiais (empresa_id, nome, cidade, unidade_prime)
        values (${e.id}, ${`${codigo} - X${i}`}, 'Não informada', ${`${codigo} - X${i}`})
        returning id`;
      criadas.push(f!.id as string);
    }
    const linha = {
      aba: 'csv',
      linha: 2,
      unidade: `${codigo} - SERVICOS`,
      codigo,
      cidade: 'Cidade Simulada',
      uf: 'PA',
    };
    const r = await repo.aplicarUnidades(
      [linha, { ...linha, linha: 3, codigo: `SEM${s}`, unidade: `SEM${s}` }],
      new Date(),
    );
    expect(r.atualizados).toBe(criadas.length);
    expect(r.avisos).toEqual([`unidade sem filial: SEM${s}`]);
    expect(r.alteradas.map((a) => a.filialId).sort()).toEqual([...criadas].sort());
    expect(r.alteradas[0]).toMatchObject({
      de: { cidade: 'Não informada', uf: 'MT' },
      para: { cidade: 'Cidade Simulada', uf: 'PA' },
    });
    const gravadas =
      await conexao.sql`select cidade, uf from filiais where id in ${conexao.sql(criadas)}`;
    expect(gravadas.every((f) => f.cidade === 'Cidade Simulada' && f.uf === 'PA')).toBe(true);
    // a mesma cidade de novo não conta como alteração
    expect((await repo.aplicarUnidades([linha], new Date())).alteradas).toEqual([]);
  });
});
