// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { randomUUID } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ChamadosRepositorioDrizzle } from './chamados.repositorio';
import { filtrosChamadosSchema } from './chamados.schema';

describeComBanco('ChamadosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ChamadosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('cria com foto, acha por id_mensagem e lista o do seed', async () => {
    const idMensagem = `teste-${sufixo()}`;
    const novo = await repo.criar(
      {
        id: randomUUID(),
        veiculoId: VEICULOS.polo,
        abertoPor: PESSOAS.thiago,
        categoria: 'pneus',
        prioridade: 'media',
        descricao: 'teste',
        origem: 'whatsapp',
        idMensagem,
        foto: {
          chave: 'chamados/x/y.jpg',
          sha256: 'a'.repeat(64),
          mimetype: 'image/jpeg',
          tamanhoBytes: 1,
        },
      },
      new Date(),
    );
    expect(novo).toMatchObject({ canal: 'whatsapp', temFoto: true, status: 'aberto' });
    expect((await repo.porIdMensagem(idMensagem))?.id).toBe(novo.id);
    const doJoao = await repo.listar(filtrosChamadosSchema.parse({ abertoPor: PESSOAS.joao }));
    expect(doJoao.length).toBeGreaterThan(0);
  });
});
