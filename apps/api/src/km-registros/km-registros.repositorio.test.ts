// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { randomUUID } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { KmRegistrosRepositorioDrizzle } from './km-registros.repositorio';

describeComBanco('KmRegistrosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new KmRegistrosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('cria e acha por id_mensagem', async () => {
    const idMensagem = `teste-${sufixo()}`;
    const novo = await repo.criar(
      {
        id: randomUUID(),
        veiculoId: VEICULOS.uno,
        condutorId: PESSOAS.maria,
        km: 1,
        fonte: 'foto',
        foto: {
          chave: 'km/x/y.jpg',
          sha256: 'b'.repeat(64),
          mimetype: 'image/jpeg',
          tamanhoBytes: 1,
        },
        origem: 'whatsapp',
        idMensagem,
      },
      new Date(),
    );
    expect(novo).toMatchObject({ fonte: 'foto', fotoSha256: 'b'.repeat(64), revisao: 'pendente' });
    expect((await repo.porIdMensagem(idMensagem))?.id).toBe(novo.id);
    expect(await repo.porIdMensagem(`nao-${sufixo()}`)).toBeNull();
  });
});
