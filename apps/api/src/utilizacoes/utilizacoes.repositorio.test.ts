// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { registrosKm, veiculos } from '@frota/db';
import { desc, eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { UtilizacoesRepositorioDrizzle } from './utilizacoes.repositorio';
import {
  criarUtilizacaoSchema,
  filtrosPossesSchema,
  filtrosUtilizacoesSchema,
  passagemSchema,
} from './utilizacoes.schema';

describeComBanco('UtilizacoesRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new UtilizacoesRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  const kmAtual = async (id: string) =>
    (await conexao.db.select().from(veiculos).where(eq(veiculos.id, id)))[0]!.kmAtual;

  it('saída → outro pega → retorno → passagem, com posses, km e saída ligada', async () => {
    const v = VEICULOS.strada;
    const km = (await kmAtual(v)) + 5;
    const base = {
      veiculoId: v,
      combustivel: '1/2',
      itinerario: 'a',
      finalidade: 'b',
      origem: 'whatsapp',
    };

    const s1 = await repo.registrar(
      criarUtilizacaoSchema.parse({
        ...base,
        condutorId: PESSOAS.maria,
        tipo: 'saida',
        km,
        idMensagem: `t-${sufixo()}`,
      }),
      new Date(),
    );
    expect(s1.posse).toMatchObject({ condutorId: PESSOAS.maria, fim: null, kmInicio: km });
    expect(await kmAtual(v)).toBe(km);
    const [ultimoKm] = await conexao.db
      .select()
      .from(registrosKm)
      .where(eq(registrosKm.veiculoId, v))
      .orderBy(desc(registrosKm.criadoEm))
      .limit(1);
    expect(ultimoKm).toMatchObject({ km, fonte: 'checklist' });
    expect((await repo.porIdMensagem(s1.utilizacao.idMensagem!))?.id).toBe(s1.utilizacao.id);

    const s2 = await repo.registrar(
      criarUtilizacaoSchema.parse({
        ...base,
        condutorId: PESSOAS.carlos,
        tipo: 'saida',
        km: km + 1,
      }),
      new Date(),
    );
    expect(s2.decisao).toMatchObject({ acao: 'abrir', encerrarAtual: true });

    const r = await repo.registrar(
      criarUtilizacaoSchema.parse({
        ...base,
        condutorId: PESSOAS.carlos,
        tipo: 'retorno',
        km: km + 2,
      }),
      new Date(),
    );
    expect(r.utilizacao.saidaId).toBe(s2.utilizacao.id);
    expect(r.posse).toBeNull();
    expect(await repo.posseAberta(v)).toBeNull();

    const p = await repo.passar(
      passagemSchema.parse({ veiculoId: v, paraCondutorId: PESSOAS.maria, km: km + 3 }),
      new Date(),
    );
    expect(p.encerrada).toBeNull();
    expect(p.aberta.condutorId).toBe(PESSOAS.maria);
    const de = await repo.passar(
      passagemSchema.parse({ veiculoId: v, paraCondutorId: PESSOAS.maria }),
      new Date(),
    );
    expect(de.decisao.acao).toBe('manter');
    const fixo = await repo.passar(
      passagemSchema.parse({ veiculoId: v, paraCondutorId: PESSOAS.carlos, fixo: true }),
      new Date(),
    );
    expect(fixo.encerrada?.condutorId).toBe(PESSOAS.maria);
    expect(
      (await conexao.db.select().from(veiculos).where(eq(veiculos.id, v)))[0]!.condutorId,
    ).toBe(PESSOAS.carlos);
    // devolve o condutor fixo do seed
    await conexao.db.update(veiculos).set({ condutorId: PESSOAS.maria }).where(eq(veiculos.id, v));

    expect(
      await repo.posses(filtrosPossesSchema.parse({ veiculoId: v, abertas: 'true' })),
    ).toHaveLength(1);
    expect(
      (await repo.listar(filtrosUtilizacoesSchema.parse({ veiculoId: v, tipo: 'retorno' }))).length,
    ).toBeGreaterThan(0);
  });

  it('posses com o nome de quem está com o veículo e restrição C4; área e aptidão', async () => {
    const v = VEICULOS.strada;
    const area = (await repo.veiculoArea(v))!;
    expect(area).toMatchObject({ id: v, filialId: expect.any(String) });
    expect(await repo.veiculoArea('00000000-0000-4000-8000-000000000999')).toBeNull();
    const base = { incluirSemDepartamento: false, vazio: false };
    const filtro = filtrosPossesSchema.parse({ veiculoId: v, abertas: 'true' });
    const [aberta] = await repo.posses(filtro, { ...base, filialIds: [area.filialId] });
    expect(aberta).toMatchObject({ veiculoId: v, condutorNome: expect.any(String) });
    expect(
      await repo.posses(filtro, { ...base, filialIds: ['00000000-0000-4000-8000-000000000000'] }),
    ).toEqual([]);
    expect(await repo.posses(filtro, { ...base, vazio: true })).toEqual([]);

    const maria = await repo.condutorPassagem(PESSOAS.maria);
    expect(maria).toMatchObject({ id: PESSOAS.maria, ativo: true, filialId: expect.any(String) });
    expect(await repo.condutorPassagem('00000000-0000-4000-8000-000000000999')).toBeNull();
  });
});
