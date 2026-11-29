// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { abastecimentos, ordensServico, rastreamentosKm, registrosKm } from '@frota/db';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { VEICULOS } from '../__fixtures__/cenario';
import { ConciliacaoRepositorioDrizzle } from './conciliacao.repositorio';

describeComBanco('ConciliacaoRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ConciliacaoRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('veículos da área, km de cada fonte no mês e upsert da aprovação', async () => {
    const todos = await repo.veiculos({ incluirSemDepartamento: false, vazio: false });
    const hilux = todos.find((v) => v.id === VEICULOS.hilux)!;
    expect(hilux.placa).toBeTruthy();
    expect(await repo.veiculos({ incluirSemDepartamento: false, vazio: true })).toEqual([]);
    const daFilial = await repo.veiculos({
      filialIds: [hilux.filialId!],
      incluirSemDepartamento: false,
      vazio: false,
    });
    expect(daFilial.every((v) => v.filialId === hilux.filialId)).toBe(true);

    // mês longe do seed (e de outra execução) para não somar com outros testes
    const mes = `${2100 + Math.floor(Math.random() * 800)}-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}`;
    const dia = (d: number) => new Date(`${mes}-${String(d).padStart(2, '0')}T12:00:00-04:00`);
    const s = sufixo();
    await conexao.db.insert(abastecimentos).values([
      {
        veiculoId: hilux.id,
        ocorridoEm: dia(2),
        posto: 'Teste',
        litros: 10,
        valor: 60,
        km: 50_000,
        combustivel: 'diesel',
        transacaoPrimeId: `t-${s}-1`,
      },
      {
        veiculoId: hilux.id,
        ocorridoEm: dia(20),
        posto: 'Teste',
        litros: 10,
        valor: 60,
        km: 51_000,
        combustivel: 'diesel',
        transacaoPrimeId: `t-${s}-2`,
      },
      {
        veiculoId: hilux.id,
        ocorridoEm: dia(21),
        posto: 'Teste',
        litros: 10,
        valor: 60,
        km: 99_999,
        combustivel: 'diesel',
        status: 'recusado',
        transacaoPrimeId: `t-${s}-3`,
      },
    ]);
    await conexao.db.insert(rastreamentosKm).values([
      { veiculoId: hilux.id, data: new Date(`${mes}-03T00:00:00Z`), kmRodado: 400, fonte: 'mobi7' },
      { veiculoId: hilux.id, data: new Date(`${mes}-04T00:00:00Z`), kmRodado: 400, fonte: 'mobi7' },
    ]);
    await conexao.db.insert(registrosKm).values([
      { veiculoId: hilux.id, km: 50_010, fonte: 'texto', registradoEm: dia(3) },
      { veiculoId: hilux.id, km: 50_900, fonte: 'foto', registradoEm: dia(19) },
    ]);
    await conexao.db.insert(ordensServico).values({
      codigo: `OS-TESTE-${s}`,
      tipo: 'servico_cliente',
      veiculoId: hilux.id,
      titulo: 'Atendimento no cliente',
      kmFaturado: 700,
      abertaEm: dia(5),
      criadoPor: 'teste',
    });

    const d = await repo.dados(mes, [hilux.id]);
    expect(d.abastecido).toEqual([
      { veiculoId: hilux.id, minimo: 50_000, maximo: 51_000, leituras: 2 },
    ]);
    expect(d.informado).toEqual([
      { veiculoId: hilux.id, minimo: 50_010, maximo: 50_900, leituras: 2 },
    ]);
    expect(d.rastreado[0]).toMatchObject({ veiculoId: hilux.id, km: 800, fontes: ['mobi7'] });
    expect(d.faturado).toEqual([{ veiculoId: hilux.id, km: 700, ordens: 1 }]);
    expect(await repo.dados(mes, [])).toMatchObject({ abastecido: [], aprovacoes: [] });

    const agora = new Date();
    const base = {
      veiculoId: hilux.id,
      mes,
      kmAbastecido: 1_000,
      kmRastreado: 800,
      kmFaturado: 700,
      maiorDesvioPct: 25,
      justificativa: 'Rastreador sem sinal',
      aprovadoPor: 'teste',
      aprovadoEm: agora,
    };
    expect(await repo.aprovar(base, agora)).toMatchObject({ mes, maiorDesvioPct: 25 });
    await repo.aprovar({ ...base, justificativa: 'Revisado de novo' }, agora);
    const depois = await repo.dados(mes, [hilux.id]);
    expect(depois.aprovacoes).toHaveLength(1);
    expect(depois.aprovacoes[0]).toMatchObject({ justificativa: 'Revisado de novo' });
  });
});
