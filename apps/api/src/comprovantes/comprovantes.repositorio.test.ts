// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { randomUUID } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ComprovantesRepositorioDrizzle } from './comprovantes.repositorio';

describeComBanco('ComprovantesRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ComprovantesRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('cria com litros e valor numéricos e acha por id_mensagem', async () => {
    const idMensagem = `teste-${sufixo()}`;
    const novo = await repo.criar(
      {
        id: randomUUID(),
        veiculoId: VEICULOS.polo,
        condutorId: PESSOAS.thiago,
        observacao: 'teste',
        litros: 40.5,
        valor: 250.9,
        km: 18_300,
        foto: null,
        origem: 'whatsapp',
        idMensagem,
      },
      new Date(),
    );
    expect(novo).toMatchObject({ litros: 40.5, valor: 250.9, km: 18_300, revisao: 'pendente' });
    expect((await repo.porIdMensagem(idMensagem))?.id).toBe(novo.id);
  });
});
