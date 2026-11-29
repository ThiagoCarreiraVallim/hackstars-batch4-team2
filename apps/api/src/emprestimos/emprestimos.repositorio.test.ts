// Postgres real (DATABASE_URL_TESTE): banco descartável migrado e com o seed. Sem a variável,
// skipped (o fluxo roda com o repositório em memória em emprestimos.controller.test.ts).
import { checklists, departamentos, filiais, possesVeiculo } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { criarBancoDescartavel, describeComBanco } from '../__fixtures__/banco';
import { PESSOAS } from '../__fixtures__/cenario';
import { EmprestimosRepositorioDrizzle } from './emprestimos.repositorio';

// ids fixos do seed (packages/db/src/seed-emprestimos.ts)
const VEICULO_DEVOLVIDO = 'e45a0000-0000-4000-8000-000000000001';
const VEICULO_SOLICITADO = 'e45a0000-0000-4000-8000-000000000002';
const EMP_DEVOLVIDO = 'e45b0000-0000-4000-8000-000000000001';

describeComBanco('EmprestimosRepositorioDrizzle (Postgres real)', () => {
  let banco: Awaited<ReturnType<typeof criarBancoDescartavel>>;
  let conexao: ReturnType<typeof banco.conectar>;
  let repo: EmprestimosRepositorioDrizzle;

  beforeAll(async () => {
    banco = await criarBancoDescartavel('emprestimos');
    conexao = banco.conectar();
    repo = new EmprestimosRepositorioDrizzle(conexao.db);
  }, 120_000);
  afterAll(async () => {
    await conexao?.sql.end();
    await banco?.descartar();
  });

  it('lê o seed com nomes, histórico e veículos com empréstimo ativo', async () => {
    const lista = await repo.listar({});
    expect(lista.map((e) => e.situacao)).toEqual(['solicitado', 'devolvido']);
    const devolvido = await repo.porId(EMP_DEVOLVIDO);
    expect(devolvido).toMatchObject({
      numero: 1,
      placa: 'EMP0A01',
      departamentoOrigemNome: 'Comercial',
      kmRodados: 398,
      problemasNovos: ['Pneus em bom estado?'],
      condutorId: PESSOAS.carlos,
    });
    expect((await repo.historico(EMP_DEVOLVIDO)).length).toBe(6);
    expect(await repo.comEmprestimoAtivo([VEICULO_DEVOLVIDO, VEICULO_SOLICITADO])).toEqual(
      new Set([VEICULO_SOLICITADO]),
    );
    expect(await repo.listar({ emprestadosPara: [] })).toEqual([]);
    expect((await repo.veiculos()).length).toBeGreaterThan(2);
    expect(await repo.porId('00000000-0000-4000-8000-000000000999')).toBeNull();
  });

  it('insere, muda com trava otimista, abre e fecha a posse; um ativo por veículo', async () => {
    const v = (await repo.veiculo(VEICULO_DEVOLVIDO))!;
    const [servicos] = await conexao.db
      .select()
      .from(departamentos)
      .where(eq(departamentos.codigo, 'servicos'));
    const [sinop] = await conexao.db.select().from(filiais).where(eq(filiais.cidade, 'Sinop'));
    expect(await repo.departamento(servicos!.id)).toMatchObject({
      nome: servicos!.nome,
      ativo: true,
    });
    const agora = new Date();
    const novo = {
      veiculoId: v.id,
      filialId: v.filialId,
      departamentoOrigemId: v.departamentoId!,
      filialDestinoId: sinop!.id,
      departamentoDestinoId: servicos!.id,
      solicitadoPor: null,
      condutorId: PESSOAS.carlos,
      dias: 2,
      motivo: 'teste',
    };
    const h = {
      atorId: 'teste',
      situacao: 'solicitado' as const,
      texto: 'Pedido.',
      ocorridoEm: agora,
    };
    const id = await repo.inserir(novo, h);
    await expect(repo.inserir(novo, h)).rejects.toThrow();

    expect(await repo.atualizar(id, 'emprestado', { situacao: 'devolvido' }, h)).toBe(false);
    expect(
      await repo.atualizar(
        id,
        'solicitado',
        { situacao: 'saida_pendente', saidaExecutorId: PESSOAS.joao },
        {
          ...h,
          situacao: 'saida_pendente',
          texto: 'Autorizado.',
        },
      ),
    ).toBe(true);
    expect(await repo.listar({ executorId: PESSOAS.joao })).toEqual([
      expect.objectContaining({ id }),
    ]);

    const posseId = await repo.abrirPosse({
      veiculoId: v.id,
      condutorId: PESSOAS.carlos,
      inicio: agora,
      kmInicio: v.kmAtual,
    });
    await repo.fecharPosse(posseId, new Date(agora.getTime() + 1000), v.kmAtual + 10);
    const [posse] = await conexao.db
      .select()
      .from(possesVeiculo)
      .where(eq(possesVeiculo.id, posseId));
    expect(posse).toMatchObject({ kmFim: v.kmAtual + 10, condutorId: PESSOAS.carlos });
  });

  it('equipe, gestores, telefones e resumo dos checklists', async () => {
    const carlos = (await repo.pessoa(PESSOAS.carlos))!;
    expect(carlos.ativo).toBe(true);
    if (carlos.departamentoId) {
      const equipe = await repo.equipe(carlos.departamentoId, carlos.filialId);
      expect(equipe.map((p) => p.id)).toContain(PESSOAS.carlos);
    }
    const gestores = await repo.gestoresDasFiliais([carlos.filialId]);
    expect(gestores.map((g) => g.pessoaId)).toContain(PESSOAS.ana);
    expect(await repo.gestoresDasFiliais([])).toEqual([]);
    expect((await repo.gestoresFrota()).map((g) => g.pessoaId)).toContain(PESSOAS.lucas);
    const fones = await repo.telefones([PESSOAS.carlos]);
    expect(fones.get(PESSOAS.carlos)).toMatch(/^\+55/);
    expect(await repo.telefones([])).toEqual(new Map());
    const [ck] = await conexao.db.select({ id: checklists.id }).from(checklists).limit(1);
    const resumo = await repo.resumoChecklists([ck!.id]);
    expect(resumo.get(ck!.id)?.fotos).toEqual(expect.any(Number));
    expect(await repo.resumoChecklists([])).toEqual(new Map());
  });
});
