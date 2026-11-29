// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { EstruturaRepositorioDrizzle } from './estrutura.repositorio';

describeComBanco('EstruturaRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new EstruturaRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('empresas e filiais do seed com contagem de veículos', async () => {
    const empresas = await repo.empresas();
    const amazonia = empresas.find((e) => e.codigo === 'amazonia')!;
    expect(amazonia.filiais).toBeGreaterThan(0);
    expect(amazonia.veiculos).toBeGreaterThan(0);
    expect(await repo.empresaPorId(amazonia.id)).toMatchObject({ codigo: 'amazonia' });

    const filiais = await repo.filiais({ empresaId: amazonia.id });
    expect(filiais.length).toBe(amazonia.filiais);
    // outros testes criam veículo sem empresa nas filiais do seed: a soma pode passar
    expect(filiais.reduce((s, f) => s + f.veiculos, 0)).toBeGreaterThanOrEqual(amazonia.veiculos);
    const sinop = (await repo.filiais({ busca: 'sinop' }))[0]!;
    expect(sinop.cidade).toBe('Sinop');
    expect(await repo.filialPorId('00000000-0000-4000-8000-000000000000')).toBeNull();

    // escopo C4: o gestor só enxerga a filial dele (e o setor não filtra filiais)
    const dele = await repo.filiais(
      {},
      { filialIds: [sinop.id], departamentoIds: ['x'], incluirSemDepartamento: true, vazio: false },
    );
    expect(dele.map((f) => f.id)).toEqual([sinop.id]);
    expect(await repo.filiais({}, { vazio: true })).toEqual([]);
  });

  it('departamentos e subunidades (áreas do orçamento)', async () => {
    const deps = await repo.departamentos({ incluirInativos: false });
    expect(deps.find((d) => d.codigo === 'servicos')!.veiculos).toBeGreaterThan(0);
    expect(deps.every((d) => d.ativo)).toBe(true);
    const areas = await repo.subunidades({ tipo: 'centro_custo', ativo: true });
    expect(areas.map((a) => a.codigo)).toEqual(expect.arrayContaining(['servicos', 'pecas']));
  });

  it('cria e atualiza filial e subunidade', async () => {
    const agora = new Date();
    const s = sufixo();
    const filial = await repo.criarFilial(
      { nome: `Teste ${s}`, cidade: 'Tapurah', uf: 'MT' },
      agora,
    );
    expect(filial).toMatchObject({ cidade: 'Tapurah', veiculos: 0, simulado: false });
    expect(await repo.atualizarFilial(filial.id, { nome: `Teste ${s} B` }, agora)).toMatchObject({
      nome: `Teste ${s} B`,
    });
    const sub = await repo.criarSubunidade(
      {
        tipo: 'regional',
        codigo: `teste_${s}`,
        nome: 'Regional teste',
        ativo: true,
        filialId: filial.id,
      },
      agora,
    );
    expect(sub).toMatchObject({ tipo: 'regional', filialId: filial.id, veiculos: 0 });
    expect(await repo.atualizarSubunidade(sub.id, { ativo: false }, agora)).toMatchObject({
      ativo: false,
    });
    expect(await repo.subunidades({ filialId: filial.id, paiId: undefined })).toHaveLength(1);
    expect(
      await repo.atualizarSubunidade(
        '00000000-0000-4000-8000-000000000000',
        { ativo: false },
        agora,
      ),
    ).toBeNull();
    expect(
      await repo.atualizarFilial('00000000-0000-4000-8000-000000000000', { nome: 'x' }, agora),
    ).toBeNull();
  });

  it('cria, renomeia, descontinua e conta pessoas e veículos do departamento', async () => {
    const agora = new Date();
    const s = sufixo();
    const base = `teste_${s}`;
    const criado = await repo.criarDepartamento({ codigo: base, nome: `Teste ${s}` }, agora);
    expect(criado).toMatchObject({ codigo: base, ativo: true, pessoas: 0, veiculos: 0 });
    expect((await repo.departamentoPorNome(`TESTE ${s}`))?.id).toBe(criado.id);
    expect(await repo.codigosDepartamento(base)).toEqual([base]);

    const renomeado = await repo.atualizarDepartamento(criado.id, { nome: `Teste ${s} B` }, agora);
    expect(renomeado).toMatchObject({ codigo: base, nome: `Teste ${s} B` });

    await repo.atualizarDepartamento(criado.id, { ativo: false }, agora);
    const ativos = await repo.departamentos({ incluirInativos: false, ids: [criado.id] });
    expect(ativos).toEqual([]);
    const todos = await repo.departamentos({ incluirInativos: true, ids: [criado.id] });
    expect(todos.map((d) => d.id)).toEqual([criado.id]);
    expect(await repo.departamentoPorId('00000000-0000-4000-8000-000000000000')).toBeNull();
    expect(
      await repo.atualizarDepartamento(
        '00000000-0000-4000-8000-000000000000',
        { ativo: true },
        agora,
      ),
    ).toBeNull();
  });
});
