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
  });

  it('departamentos e subunidades (áreas do orçamento)', async () => {
    const deps = await repo.departamentos();
    expect(deps.find((d) => d.codigo === 'servicos')!.veiculos).toBeGreaterThan(0);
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
});
