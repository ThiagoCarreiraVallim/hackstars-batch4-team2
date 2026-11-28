// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { AtendimentosRepositorioDrizzle } from './atendimentos.repositorio';
import { filtrosAtendimentosSchema } from './atendimentos.schema';

describeComBanco('AtendimentosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new AtendimentosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('cria, acha por id_mensagem, atualiza, lista e traz os vinculados', async () => {
    const agora = new Date();
    // dia fictício por execução para não colidir com outras
    const dia = `2${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
    const codigo = `OS-${dia}-0001`;
    const idMensagem = `teste-${sufixo()}`;
    const novo = await repo.criar(
      {
        codigo,
        pessoaId: PESSOAS.thiago,
        veiculoId: VEICULOS.polo,
        canal: 'whatsapp',
        prioridade: 'media',
        idMensagem,
      },
      agora,
    );
    expect(novo).toMatchObject({ codigo, pessoaNome: 'Thiago Vallim', veiculoPlaca: 'RQP3E45' });
    expect((await repo.porIdMensagem(idMensagem))?.id).toBe(novo.id);
    expect(await repo.ultimoCodigoDoDia(dia)).toBe(codigo);
    expect(await repo.ultimoCodigoDoDia('19000101')).toBeNull();

    const alterado = await repo.atualizar(
      novo.id,
      { situacao: 'resolvido', encerradoEm: agora },
      agora,
    );
    expect(alterado?.situacao).toBe('resolvido');
    expect(await repo.atualizar('00000000-0000-4000-8000-000000000000', {}, agora)).toBeNull();

    const lista = await repo.listar(
      filtrosAtendimentosSchema.parse({ pessoaId: PESSOAS.thiago, situacao: 'resolvido' }),
    );
    expect(lista.map((a) => a.id)).toContain(novo.id);
    expect(await repo.vinculados(novo.id)).toEqual({
      chamados: [],
      checklists: [],
      utilizacoes: [],
      registrosKm: [],
      comprovantes: [],
    });
  });
});
