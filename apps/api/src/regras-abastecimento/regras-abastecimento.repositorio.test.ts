// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { RegrasAbastecimentoRepositorioDrizzle } from './regras-abastecimento.repositorio';
import { criarRegraSchema } from './regras-abastecimento.schema';

describeComBanco('RegrasAbastecimentoRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new RegrasAbastecimentoRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('regra padrão do seed com horário HH:MM', async () => {
    const [geral] = await repo.listar({ escopo: 'geral', ativo: true });
    expect(geral).toMatchObject({ horaInicio: '05:00', horaFim: '21:00', maxPorDia: 3 });
    expect(await repo.porId(geral!.id)).toMatchObject({ id: geral!.id });
    expect(await repo.porId('00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('cria regra por veículo, edita subindo a versão', async () => {
    const [polo] = await conexao.sql`select id, filial_id from veiculos where placa = 'RQP3E45'`;
    expect(await repo.veiculo(polo!.id)).toEqual({ id: polo!.id, filialId: polo!.filial_id });
    const agora = new Date();
    const regra = await repo.criar(
      criarRegraSchema.parse({ escopo: 'veiculo', veiculoId: polo!.id, maxPorDia: 2 }),
      'teste',
      agora,
    );
    expect(regra).toMatchObject({ versao: 1, atualizadoPor: 'teste', maxPorDia: 2 });
    const editada = await repo.atualizar(regra.id, { maxPorDia: 1, ativo: false }, 'teste', agora);
    expect(editada).toMatchObject({ versao: 2, maxPorDia: 1, ativo: false });
    expect(
      await repo.atualizar('00000000-0000-4000-8000-000000000000', { maxPorDia: 1 }, 't', agora),
    ).toBeNull();
    expect(await repo.veiculo('00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('tanques: lista com contagem, cria, edita e remove', async () => {
    const strada = (await repo.tanques({ busca: 'strada' }))[0]!;
    expect(strada).toMatchObject({ capacidadeL: 58 });
    expect(strada.veiculos).toBeGreaterThanOrEqual(0);
    const agora = new Date();
    const novo = await repo.criarTanque(
      { marca: 'Teste', modelo: `M ${sufixo()}`, capacidadeL: 40 },
      agora,
    );
    expect(novo.veiculos).toBe(0);
    expect(await repo.atualizarTanque(novo.id, { capacidadeL: 41.5 }, agora)).toMatchObject({
      capacidadeL: 41.5,
    });
    expect(await repo.removerTanque(novo.id)).toBe(true);
    expect(await repo.removerTanque(novo.id)).toBe(false);
    expect(await repo.atualizarTanque(novo.id, { capacidadeL: 1 }, agora)).toBeNull();
  });

  it('nome de quem alterou vem de usuarios pelo sub', async () => {
    const [geral] = await repo.listar({ escopo: 'geral', ativo: true });
    expect(geral).toHaveProperty('atualizadoPorNome');
  });

  it('tanque por veículo: busca pela placa, grava e volta para a do modelo', async () => {
    const area = { incluirSemDepartamento: false, vazio: false };
    const { itens, total } = await repo.tanquesVeiculos(
      { busca: 'rqp-3e45', pagina: 1, porPagina: 40 },
      area,
    );
    expect(total).toBe(1);
    const polo = itens[0]!;
    expect(polo).toMatchObject({ placa: 'RQP3E45' });
    const original = polo.capacidadeVeiculoL;
    const agora = new Date();
    const gravado = await repo.definirTanqueVeiculo(polo.veiculoId, 61, agora);
    expect(gravado).toMatchObject({ capacidadeVeiculoL: 61, capacidadeEfetivaL: 61 });
    const semProprio = await repo.definirTanqueVeiculo(polo.veiculoId, null, agora);
    expect(semProprio).toMatchObject({
      capacidadeVeiculoL: null,
      capacidadeEfetivaL: semProprio!.capacidadeModeloL,
    });
    await repo.definirTanqueVeiculo(polo.veiculoId, original, agora);
    expect(
      await repo.definirTanqueVeiculo('00000000-0000-4000-8000-000000000000', 50, agora),
    ).toBeNull();
    const vazio = await repo.tanquesVeiculos(
      { pagina: 1, porPagina: 40 },
      { ...area, vazio: true },
    );
    expect(vazio).toEqual({ itens: [], total: 0 });
    const pagina = await repo.tanquesVeiculos({ pagina: 1, porPagina: 2 }, area);
    expect(pagina.itens.length).toBeLessThanOrEqual(2);
  });
});
