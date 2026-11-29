// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { abastecimentos, condutores, veiculos } from '@frota/db';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { CotasRepositorioDrizzle } from './cotas.repositorio';

describe('CotasRepositorioDrizzle (unidade)', () => {
  it('pessoa inexistente = undefined', async () => {
    const db = { select: () => ({ from: () => ({ where: async () => [] }) }) };
    const repo = new CotasRepositorioDrizzle(db as never);
    expect(await repo.cotaDa('x')).toBeUndefined();
  });
});

describeComBanco('CotasRepositorioDrizzle (Postgres)', () => {
  const conexao = conectarTeste();
  const repo = new CotasRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('lê a cota, soma o consumo aprovado do intervalo e grava a cota', async () => {
    const [pessoa] = await conexao.db
      .select({ id: condutores.id, cota: condutores.cotaLitrosMes })
      .from(condutores)
      .limit(1);
    expect(pessoa).toBeDefined();
    expect(await repo.cotaDa(pessoa!.id)).toBe(pessoa!.cota);
    const [veiculo] = await conexao.db.select({ id: veiculos.id }).from(veiculos).limit(1);
    const quando = new Date('2031-03-15T12:00:00Z');
    const [ab] = await conexao.db
      .insert(abastecimentos)
      .values({
        veiculoId: veiculo!.id,
        condutorId: pessoa!.id,
        ocorridoEm: quando,
        posto: 'Posto Simulado',
        litros: 12.5,
        valor: 70,
        combustivel: 'gasolina',
        status: 'aprovado',
        simulado: true,
      })
      .returning({ id: abastecimentos.id });
    try {
      const consumo = await repo.consumo(
        pessoa!.id,
        new Date('2031-03-01T04:00:00Z'),
        new Date('2031-04-01T04:00:00Z'),
      );
      expect(consumo).toEqual({ litros: 12.5, abastecimentos: 1 });
      await repo.definirCota(pessoa!.id, 99, new Date());
      expect(await repo.cotaDa(pessoa!.id)).toBe(99);
    } finally {
      await repo.definirCota(pessoa!.id, pessoa!.cota, new Date());
      await conexao.db.delete(abastecimentos).where(eq(abastecimentos.id, ab!.id));
    }
  });
});
