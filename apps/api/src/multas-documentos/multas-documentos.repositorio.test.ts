// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { MultasDocumentosRepositorioDrizzle } from './multas-documentos.repositorio';

describeComBanco('MultasDocumentosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new MultasDocumentosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('multas e documentos: cria, lista, atualiza', async () => {
    const [polo] = await conexao.sql`select id from veiculos where placa = 'RQP3E45'`;
    const agora = new Date();
    const m = await repo.criarMulta(
      {
        veiculoId: polo!.id,
        dataInfracao: agora,
        descricao: 'Teste',
        valor: 88.38,
        status: 'recebida',
        prazoIndicacao: new Date('2031-01-10T00:00:00Z'),
      },
      agora,
    );
    expect(m).toMatchObject({ valor: 88.38, placa: 'RQP3E45' });
    expect(await repo.atualizarMulta(m.id, { valor: 100, status: 'paga' }, agora)).toMatchObject({
      valor: 100,
      status: 'paga',
    });
    expect(
      (await repo.multas({ veiculoId: polo!.id, status: 'paga' })).some((x) => x.id === m.id),
    ).toBe(true);
    const d = await repo.criarDocumento(
      {
        veiculoId: polo!.id,
        tipo: 'crlv',
        prazoEnvioDias: 30,
        vencimento: new Date('2031-03-31T00:00:00Z'),
      },
      agora,
    );
    expect(d).toMatchObject({ tipo: 'crlv', enviado: false, placa: 'RQP3E45' });
    expect(await repo.atualizarDocumento(d.id, { prazoEnvioDias: 15 }, agora)).toMatchObject({
      prazoEnvioDias: 15,
    });
    expect((await repo.documentos({ veiculoId: polo!.id, tipo: 'crlv' })).length).toBeGreaterThan(
      0,
    );
    const nulo = '00000000-0000-4000-8000-000000000000';
    expect(await repo.atualizarMulta(nulo, { valor: 1 }, agora)).toBeNull();
    expect(await repo.atualizarDocumento(nulo, { prazoEnvioDias: 1 }, agora)).toBeNull();
  });
});
