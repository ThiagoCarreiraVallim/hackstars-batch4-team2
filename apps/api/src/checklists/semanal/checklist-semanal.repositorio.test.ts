// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { randomUUID } from 'node:crypto';
import { checklistAvisos, checklistFotos, checklists } from '@frota/db';
import { inArray } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../../__fixtures__/cenario';
import { ChecklistsRepositorioDrizzle } from '../checklists.repositorio';
import { ChecklistSemanalRepositorioDrizzle } from './checklist-semanal.repositorio';

// Veículos do seed do checklist semanal (packages/db/src/seed-checklist-semanal.ts).
const EM_APROVACAO = 'c5000000-0000-4000-8000-000000000004';

describeComBanco('ChecklistSemanalRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ChecklistSemanalRepositorioDrizzle(conexao);
  const criados: string[] = [];
  const avisos: string[] = [];
  afterAll(async () => {
    if (avisos.length)
      await conexao.db.delete(checklistAvisos).where(inArray(checklistAvisos.idEvento, avisos));
    if (criados.length) await conexao.db.delete(checklists).where(inArray(checklists.id, criados));
    await conexao.sql.end();
  });

  it('veículos com usuários, entregas, pendente e fotos a refazer; filtros', async () => {
    const agora = new Date();
    const desde = new Date(agora.getTime() - 21 * 86_400_000);
    const id = randomUUID();
    criados.push(id);
    await conexao.db.insert(checklists).values({
      id,
      veiculoId: VEICULOS.polo,
      condutorId: PESSOAS.thiago,
      realizadoEm: agora,
      criadoEm: agora,
      prazoSituacao: 'no_prazo',
    });
    await conexao.db.insert(checklistFotos).values([
      {
        checklistId: id,
        posicao: 'frente',
        chave: 'k1',
        sha256: 'a'.repeat(64),
        capturadaEm: agora,
        validacaoIa: 'recusada',
        criadoEm: new Date(agora.getTime() - 2000),
      },
      {
        checklistId: id,
        posicao: 'traseira',
        chave: 'k2',
        sha256: 'b'.repeat(64),
        capturadaEm: agora,
        validacaoIa: 'recusada',
        criadoEm: new Date(agora.getTime() - 2000),
      },
      {
        checklistId: id,
        posicao: 'traseira',
        chave: 'k3',
        sha256: 'c'.repeat(64),
        capturadaEm: agora,
        validacaoIa: 'aprovada',
        criadoEm: agora,
      },
    ]);

    const [polo] = await repo.veiculos({ veiculoId: VEICULOS.polo }, desde, agora);
    expect(polo).toMatchObject({
      id: VEICULOS.polo,
      placa: 'RQP3E45',
      ultimoChecklistId: id,
      fotosRefazer: ['frente'],
    });
    expect(polo!.entreguesEm.map((d) => d.getTime())).toContain(agora.getTime());

    const [pendente] = await repo.veiculos({ veiculoId: EM_APROVACAO }, desde, agora);
    expect(pendente?.pendente?.aprovacaoAte).toBeInstanceOf(Date);

    const doThiago = await repo.veiculos({ usuarioPessoaId: PESSOAS.thiago }, desde, agora);
    expect(doThiago.map((v) => v.id)).toContain(VEICULOS.polo);
    expect(doThiago.every((v) => v.usuarios.some((u) => u.pessoaId === PESSOAS.thiago))).toBe(true);
    expect(await repo.veiculos({ filialIds: [] }, desde, agora)).toEqual([]);
    expect(
      await repo.veiculos({ veiculoId: VEICULOS.polo, filialIds: [randomUUID()] }, desde, agora),
    ).toEqual([]);
    expect(
      await repo.veiculos(
        { veiculoId: VEICULOS.polo, departamentoIds: [randomUUID()], empresaIds: [randomUUID()] },
        desde,
        agora,
      ),
    ).toEqual([]);

    // em aprovação vencido aparece para o tick
    const futuro = new Date(agora.getTime() + 3600_000);
    expect((await repo.pendentesVencidos(futuro)).map((p) => p.veiculoId)).toContain(EM_APROVACAO);
  });

  it('gestores da filial, telefone principal, pessoa, avisos e trava', async () => {
    const [polo] = await repo.veiculos({ veiculoId: VEICULOS.polo }, new Date(0), new Date());
    const gestores = await repo.gestores(polo!.filialId);
    expect(gestores.map((g) => g.pessoaId)).toContain(PESSOAS.ana);
    const fones = await repo.telefones([PESSOAS.ana, PESSOAS.thiago]);
    expect(fones.get(PESSOAS.ana)).toMatch(/^\+55/);
    expect((await repo.telefones([])).size).toBe(0);
    expect(await repo.pessoa(PESSOAS.ana)).toMatchObject({ papel: 'gestor_filial', ativo: true });
    expect(await repo.pessoa(randomUUID())).toBeNull();

    const id = `teste:${randomUUID()}`;
    avisos.push(id);
    const aviso = { idEvento: id, tipo: 'checklist_lembrete', veiculoId: VEICULOS.polo };
    expect(await repo.reservarAvisos([aviso])).toEqual([id]);
    expect(await repo.reservarAvisos([aviso])).toEqual([]);
    await repo.desfazerAvisos([id]);
    expect(await repo.reservarAvisos([aviso])).toEqual([id]);
    expect(await repo.reservarAvisos([])).toEqual([]);
    await repo.desfazerAvisos([]);

    // segunda execução simultânea não entra
    let segunda: unknown;
    const primeira = await repo.comTrava(async () => {
      const outraConexao = conectarTeste();
      segunda = await new ChecklistSemanalRepositorioDrizzle(outraConexao).comTrava(
        async () => 'x',
      );
      await outraConexao.sql.end();
      return 'ok';
    });
    expect(primeira).toEqual({ executou: true, valor: 'ok' });
    expect(segunda).toEqual({ executou: false });
    expect(await repo.comTrava(async () => 1)).toEqual({ executou: true, valor: 1 });
  });

  it('recusado não conta como entrega nem como último; vira pendência até ser refeito', async () => {
    const checklistsRepo = new ChecklistsRepositorioDrizzle(conexao.db);
    const agora = new Date(Date.now() + 3_600_000); // depois de tudo o que o seed e os testes criaram
    const desde = new Date(agora.getTime() - 21 * 86_400_000);
    const novo = async (em: Date) => {
      const id = randomUUID();
      criados.push(id);
      await conexao.db.insert(checklists).values({
        id,
        veiculoId: VEICULOS.polo,
        condutorId: PESSOAS.thiago,
        realizadoEm: em,
        criadoEm: em,
        prazoSituacao: 'no_prazo',
      });
      return id;
    };
    const id = await novo(agora);
    const recusa = { recusadoPor: 'sub-teste', motivo: 'Fotos de outro veículo', agora };
    expect(await checklistsRepo.recusar(id, recusa)).toBe(true);
    expect(await checklistsRepo.recusar(id, recusa)).toBe(false);
    expect(await checklistsRepo.porId(id)).toMatchObject({
      prazoSituacao: 'recusado',
      revisao: 'recusado',
      recusadoPor: 'sub-teste',
      motivoRecusa: 'Fotos de outro veículo',
      recusadoEm: agora,
    });
    expect((await checklistsRepo.ultimoDoVeiculo(VEICULOS.polo))?.id).not.toBe(id);
    const h = await checklistsRepo.historicoSemanal(VEICULOS.polo, desde);
    expect(h.entreguesEm.map((d) => d.getTime())).not.toContain(agora.getTime());

    const [antes] = await repo.veiculos({ veiculoId: VEICULOS.polo }, desde, agora);
    expect(antes!.ultimoChecklistId).not.toBe(id);
    expect(antes!.entreguesEm.map((d) => d.getTime())).not.toContain(agora.getTime());
    expect(antes!.recusa).toEqual({
      checklistId: id,
      motivo: 'Fotos de outro veículo',
      recusadoEm: agora,
    });

    const refeito = await novo(new Date(agora.getTime() + 60_000));
    const [depois] = await repo.veiculos({ veiculoId: VEICULOS.polo }, desde, agora);
    expect(depois).toMatchObject({ ultimoChecklistId: refeito, recusa: null });
  });
});
