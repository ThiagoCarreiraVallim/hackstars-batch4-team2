// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ConsultasAgenteRepositorioDrizzle } from './consultas-agente.repositorio';
import {
  filtrosAbastecimentosVeiculoSchema,
  filtrosMultasSchema,
  filtrosRevisoesVeiculoSchema,
} from './consultas-agente.schema';

describeComBanco('ConsultasAgenteRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ConsultasAgenteRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('Polo: a transação de 60 L recusada pelo Prime em 28/11', async () => {
    const lista = await repo.abastecimentos(
      VEICULOS.polo,
      filtrosAbastecimentosVeiculoSchema.parse({ desde: '2026-11-28', ate: '2026-11-28' }),
    );
    const recusada = lista.find((a) => a.status === 'recusado');
    expect(recusada).toMatchObject({ litros: 60, codigoBloqueio: expect.any(String) });
    expect(recusada!.data).toBeInstanceOf(Date);
    expect(
      await repo.abastecimentos(
        VEICULOS.polo,
        filtrosAbastecimentosVeiculoSchema.parse({ desde: '2030-01-01' }),
      ),
    ).toEqual([]);
  });

  it('revisões com data AAAA-MM-DD e multas do João com valor number', async () => {
    const revisoes = await repo.revisoes(VEICULOS.hilux, filtrosRevisoesVeiculoSchema.parse({}));
    expect(revisoes.length).toBeGreaterThan(0);
    for (const r of revisoes) {
      if (r.dataPrevista) expect(r.dataPrevista).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    const multas = await repo.multas(filtrosMultasSchema.parse({ condutorId: PESSOAS.joao }));
    expect(multas.length).toBeGreaterThan(0);
    expect(typeof multas[0]!.valor).toBe('number');
  });
});
