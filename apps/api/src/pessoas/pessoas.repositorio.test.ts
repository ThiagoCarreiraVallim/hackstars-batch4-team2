// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { condutores, telefonesPessoa } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { PESSOAS } from '../__fixtures__/cenario';
import { PessoasRepositorioDrizzle } from './pessoas.repositorio';

describeComBanco('PessoasRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new PessoasRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('acha o João do seed pelo principal (variantes) e pelo segundo telefone', async () => {
    const principal = await repo.porTelefones(['+556699990001', '+5566999990001']);
    expect(principal).toMatchObject({ pessoa: { id: PESSOAS.joao }, telefone: '+5566999990001' });
    const segundo = await repo.porTelefones(['+5566999990021']);
    expect(segundo?.pessoa.id).toBe(PESSOAS.joao);
    expect(await repo.porTelefones(['+5511000000000'])).toBeNull();
    expect(await repo.porTelefones([])).toBeNull();
    expect(await repo.existe(PESSOAS.joao)).toBe(true);
    expect((await repo.pessoa(PESSOAS.joao))?.filialId).toEqual(expect.any(String));
    expect(await repo.pessoa('00000000-0000-4000-8000-000000000999')).toBeNull();
  });

  it('ficha: cadastro com filial, telefones (principal primeiro) e veículos vinculados', async () => {
    const f = await repo.ficha(PESSOAS.joao);
    expect(f?.pessoa.id).toBe(PESSOAS.joao);
    expect(f?.filial).toEqual(expect.any(String));
    expect(f!.telefones.length).toBeGreaterThanOrEqual(2);
    expect(f!.telefones[0]!.principal).toBe(true);
    for (const v of f!.veiculos)
      expect(v).toMatchObject({ id: expect.any(String), placa: expect.any(String) });
    expect(f!.posseAtual === null || typeof f!.posseAtual.placa === 'string').toBe(true);
    expect(await repo.ficha('00000000-0000-4000-8000-000000000999')).toBeNull();
  });

  it('adiciona, troca o principal (espelha em condutores.telefone) e remove', async () => {
    const pessoa = PESSOAS.carlos;
    const numero = `+55669${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
    const novo = await repo.adicionarTelefone(
      pessoa,
      { telefone: numero, principal: false, verificado: false },
      new Date(),
    );
    expect(novo.principal).toBe(false);

    const principal = await repo.atualizarTelefone(pessoa, novo.id, {
      principal: true,
      verificado: true,
    });
    expect(principal).toMatchObject({ principal: true, verificado: true });
    const [carlos] = await conexao.db.select().from(condutores).where(eq(condutores.id, pessoa));
    expect(carlos!.telefone).toBe(numero.slice(1));
    const lista = await repo.telefones(pessoa);
    expect(lista.filter((t) => t.principal).map((t) => t.id)).toEqual([novo.id]);

    // volta o principal do seed e remove o número de teste
    const original = lista.find((t) => t.telefone === '+5566999990003')!;
    await repo.atualizarTelefone(pessoa, original.id, { principal: true });
    expect(await repo.removerTelefone(pessoa, original.id)).toBe(false); // principal não sai
    expect(await repo.removerTelefone(pessoa, novo.id)).toBe(true);
    expect(await repo.atualizarTelefone(pessoa, novo.id, { verificado: true })).toBeNull();
    const [depois] = await conexao.db.select().from(condutores).where(eq(condutores.id, pessoa));
    expect(depois!.telefone).toBe('5566999990003');
  });

  it('trigger: mudar condutores.telefone cria/atualiza o principal; número alheio é 23505', async () => {
    const pessoa = PESSOAS.maria;
    const antes = (await repo.telefones(pessoa)).find((t) => t.principal)!;
    const numero = `55669${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
    await conexao.db.update(condutores).set({ telefone: numero }).where(eq(condutores.id, pessoa));
    const lista = await repo.telefones(pessoa);
    expect(lista.find((t) => t.principal)?.telefone).toBe(`+${numero}`);
    expect(lista.find((t) => t.id === antes.id)?.principal).toBe(false);

    await expect(
      conexao.db
        .update(condutores)
        .set({ telefone: '5566999990021' }) // segundo número do João
        .where(eq(condutores.id, pessoa)),
    ).rejects.toMatchObject({ cause: { code: '23505' } });

    // restaura o seed
    await conexao.db
      .update(condutores)
      .set({ telefone: antes.telefone.slice(1) })
      .where(eq(condutores.id, pessoa));
    await conexao.db.delete(telefonesPessoa).where(eq(telefonesPessoa.telefone, `+${numero}`));
    expect((await repo.telefones(pessoa)).find((t) => t.principal)?.id).toBe(antes.id);
  });
});
