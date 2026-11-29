// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { ManutencaoRepositorioDrizzle } from './manutencao.repositorio';
import {
  criarOrdemSchema,
  filtrosManutencoesSchema,
  filtrosOrdensSchema,
} from './manutencao.schema';

describeComBanco('ManutencaoRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ManutencaoRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('OS com código sequencial do dia, manutenção com baixa de revisão', async () => {
    const [polo] = await conexao.sql`select id from veiculos where placa = 'RQP3E45'`;
    const v = (await repo.veiculo(polo!.id))!;
    const agora = new Date('2031-01-15T15:00:00Z');
    const dados = criarOrdemSchema.parse({ tipo: 'manutencao', titulo: 'Teste', veiculoId: v.id });
    const a = await repo.criarOrdem({ ...dados, filialId: v.filialId }, 'teste', agora);
    const b = await repo.criarOrdem({ ...dados, filialId: v.filialId }, 'teste', agora);
    expect(Number(b.codigo.slice(-4))).toBe(Number(a.codigo.slice(-4)) + 1);
    expect(a.codigo.startsWith('OS-20310115-')).toBe(true);
    expect(a.placa).toBe('RQP3E45');
    expect(await repo.atualizarOrdem(a.id, { situacao: 'concluida' }, agora)).toMatchObject({
      situacao: 'concluida',
    });
    const lista = await repo.ordens(
      filtrosOrdensSchema.parse({ busca: 'OS-20310115', desde: '2031-01-15', ate: '2031-01-15' }),
    );
    expect(lista.length).toBeGreaterThanOrEqual(2);
    expect(lista[0]).toMatchObject({ chamadoProtocolo: null, criadoPorNome: null });
    expect(lista[0]).toHaveProperty('departamentoId');
    // C4: restrição de outra filial não traz as OS do Polo; a da filial dele traz
    const filtro = filtrosOrdensSchema.parse({ busca: 'OS-20310115' });
    const base = { incluirSemDepartamento: false, vazio: false };
    const fora = await repo.ordens(filtro, {
      ...base,
      filialIds: ['00000000-0000-4000-8000-000000000000'],
    });
    expect(fora.filter((o) => o.id === a.id)).toEqual([]);
    const dentro = await repo.ordens(filtro, { ...base, filialIds: [v.filialId] });
    expect(dentro.some((o) => o.id === a.id)).toBe(true);
    expect(await repo.ordens(filtro, { ...base, vazio: true })).toEqual([]);

    const revisao = await repo.criarRevisao(
      { veiculoId: v.id, descricao: 'Teste', kmPrevisto: 99_000 },
      agora,
    );
    expect(revisao).toMatchObject({ realizada: false, kmAtual: expect.any(Number) });
    const m = await repo.criarManutencao(
      {
        veiculoId: v.id,
        tipo: 'revisao',
        descricao: 'Teste',
        custo: 123.45,
        data: new Date('2031-01-15T00:00:00Z'),
        revisaoProgramadaId: revisao.id,
      },
      agora,
    );
    expect(m).toMatchObject({ custo: 123.45, placa: 'RQP3E45' });
    expect(await repo.revisaoPorId(revisao.id)).toMatchObject({
      realizada: true,
      manutencaoId: m.id,
    });
    expect(await repo.atualizarManutencao(m.id, { custo: 200 }, agora)).toMatchObject({
      custo: 200,
    });
    expect(
      (
        await repo.manutencoes(
          filtrosManutencoesSchema.parse({ veiculoId: v.id, desde: '2031-01-01' }),
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(await repo.atualizarRevisao(revisao.id, { descricao: 'Outra' }, agora)).toMatchObject({
      descricao: 'Outra',
    });
    expect(
      (await repo.revisoes({ veiculoId: v.id, realizada: true, diasAlerta: 30, kmAlerta: 1000 }))
        .length,
    ).toBeGreaterThan(0);
    const nulo = '00000000-0000-4000-8000-000000000000';
    expect(await repo.atualizarOrdem(nulo, { titulo: 'x' }, agora)).toBeNull();
    expect(await repo.atualizarManutencao(nulo, { custo: 1 }, agora)).toBeNull();
    expect(await repo.atualizarRevisao(nulo, { descricao: 'x' }, agora)).toBeNull();
    expect(await repo.veiculo(nulo)).toBeNull();
  });
});
