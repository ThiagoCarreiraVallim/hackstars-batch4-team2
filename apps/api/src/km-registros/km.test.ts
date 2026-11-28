// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { veiculos } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { gravarKm } from './km';

describeComBanco('gravarKm (Postgres real)', () => {
  const conexao = conectarTeste();
  afterAll(() => conexao.sql.end());

  const kmAtual = async () =>
    (await conexao.db.select().from(veiculos).where(eq(veiculos.id, VEICULOS.uno)))[0]!.kmAtual;

  it('registra e só sobe o km do veículo', async () => {
    const antes = await kmAtual();
    const agora = new Date();
    const r = await conexao.db.transaction((tx) =>
      gravarKm(
        tx,
        { veiculoId: VEICULOS.uno, condutorId: PESSOAS.maria, km: antes + 10, fonte: 'manual' },
        agora,
      ),
    );
    expect(r).toMatchObject({ km: antes + 10, fonte: 'manual', revisao: 'pendente' });
    expect(await kmAtual()).toBe(antes + 10);
    await gravarKm(conexao.db, { veiculoId: VEICULOS.uno, km: 1, fonte: 'manual' }, agora);
    expect(await kmAtual()).toBe(antes + 10);
  });
});
