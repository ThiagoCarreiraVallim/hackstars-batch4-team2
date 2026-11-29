// Postgres real (DATABASE_URL_TESTE, banco migrado e com seed). Sem a variável: skipped.
import { randomUUID } from 'node:crypto';
import { eventosCartao, veiculos } from '@frota/db';
import { desc, eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { MODELO_C1, PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ChecklistsRepositorioDrizzle } from './checklists.repositorio';
import { criarChecklistSchema } from './checklists.schema';

describeComBanco('ChecklistsRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ChecklistsRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('modelo C1 com 5 fotos; cria com foto e km; revisa com dano; libera cartão', async () => {
    const modelo = await repo.modelo();
    expect(modelo?.id).toBe(MODELO_C1);
    expect(modelo?.fotosExigidas.map((f) => f.posicao)).toEqual([
      'frente',
      'lateral_direita',
      'lateral_esquerda',
      'traseira',
      'painel_hodometro',
    ]);
    const veiculo = (await repo.veiculo(VEICULOS.polo))!;
    expect(veiculo.placa).toBe('RQP3E45');

    const id = randomUUID();
    const idMensagem = `teste-${sufixo()}`;
    const base = criarChecklistSchema.parse({
      veiculoId: VEICULOS.polo,
      condutorId: PESSOAS.thiago,
      itensNok: ['farol'],
      respostas: [{ item: 'oleo_do_motor', valor: 'ok' }],
      origem: 'whatsapp',
      idMensagem,
    });
    const { fotos: _f, km: _k, modeloId: _m, realizadoEm: _r, ...dados } = base;
    const ck = await repo.criar(
      {
        ...dados,
        id,
        km: veiculo.kmAtual + 1,
        kmInformado: true,
        modelo,
        realizadoEm: new Date(),
        prazoSituacao: 'no_prazo',
        aprovacaoAte: null,
        fotos: [
          {
            chave: `checklists/${id}/x.jpg`,
            sha256: 'c'.repeat(64),
            mimetype: 'image/jpeg',
            tamanhoBytes: 3,
            posicao: 'frente',
            fotoExigidaId: modelo!.fotosExigidas[0]!.id,
            capturadaEm: new Date(),
            latitude: null,
            longitude: null,
          },
        ],
      },
      new Date(),
    );
    expect(ck).toMatchObject({ veiculoPlaca: 'RQP3E45', revisao: 'pendente', itensNok: ['farol'] });
    expect(ck.fotos[0]).toMatchObject({ posicao: 'frente', validacaoIa: 'pendente' });
    expect((await repo.porIdMensagem(idMensagem))?.id).toBe(id);
    expect((await repo.ultimoDoVeiculo(VEICULOS.polo))?.id).toBe(id);
    expect((await repo.foto(ck.fotos[0]!.id))?.chave).toBe(`checklists/${id}/x.jpg`);
    const mesma = await repo.adicionarFoto(id, {
      chave: 'x',
      sha256: 'c'.repeat(64),
      mimetype: 'image/jpeg',
      tamanhoBytes: 3,
      posicao: 'frente',
      fotoExigidaId: null,
      capturadaEm: new Date(),
      latitude: null,
      longitude: null,
    });
    expect(mesma.id).toBe(ck.fotos[0]!.id);
    expect(
      (
        await repo.listar({ revisao: 'pendente', veiculoId: VEICULOS.polo, limite: 50, offset: 0 })
      ).map((c) => c.id),
    ).toContain(id);

    const revisado = await repo.revisar(
      id,
      {
        situacao: 'aprovado',
        danos: [{ descricao: 'risco', posicao: 'frente', checklistFotoId: ck.fotos[0]!.id }],
      },
      'sub-teste',
      new Date(),
    );
    expect(revisado).toMatchObject({ revisao: 'aprovado', revisadoPor: 'sub-teste' });
    expect(revisado!.danos[0]).toMatchObject({
      descricao: 'risco',
      revisao: 'aprovado',
      condutorId: PESSOAS.thiago,
    });
    expect(
      await repo.revisar(randomUUID(), { situacao: 'aprovado', danos: [] }, 'x', new Date()),
    ).toBeNull();

    // em aprovação → entra no histórico como pendente; aprovar só uma vez
    const tarde = randomUUID();
    const agora = new Date();
    const aprovacaoAte = new Date(agora.getTime() + 10 * 60_000);
    await repo.criar(
      {
        ...dados,
        idMensagem: `teste-${sufixo()}`,
        id: tarde,
        km: veiculo.kmAtual + 1,
        kmInformado: false,
        modelo,
        realizadoEm: agora,
        prazoSituacao: 'em_aprovacao',
        aprovacaoAte,
        fotos: [],
      },
      agora,
    );
    const historico = await repo.historicoSemanal(
      VEICULOS.polo,
      new Date(agora.getTime() - 60_000),
    );
    expect(historico.pendente).toMatchObject({ checklistId: tarde, aprovacaoAte });
    expect(historico.entreguesEm.length).toBeGreaterThan(0); // o `id` acima, no prazo
    expect(
      await repo.aprovar(tarde, { prazoSituacao: 'aprovado_gestor', aprovadoPor: 'sub-g', agora }),
    ).toBe(true);
    expect(
      await repo.aprovar(tarde, {
        prazoSituacao: 'aprovado_automatico',
        aprovadoPor: 'sistema',
        agora,
      }),
    ).toBe(false);
    expect(await repo.porId(tarde)).toMatchObject({
      prazoSituacao: 'aprovado_gestor',
      aprovadoPor: 'sub-g',
      aprovacaoAte,
    });

    await repo.registrarEventoCartao(
      {
        veiculoId: VEICULOS.polo,
        acao: 'bloquear',
        motivo: '[checklist] teste',
        sucesso: true,
        respostaPrime: null,
        executadoPor: 'sistema',
      },
      new Date(),
    );
    const [bloqueado] = await conexao.db
      .select()
      .from(veiculos)
      .where(eq(veiculos.id, VEICULOS.polo));
    expect(bloqueado).toMatchObject({
      cartaoStatus: 'bloqueado',
      cartaoMotivo: '[checklist] teste',
    });
    await repo.registrarEventoCartao(
      {
        veiculoId: VEICULOS.polo,
        acao: 'liberar',
        motivo: 'Checklist em dia.',
        sucesso: true,
        respostaPrime: null,
        executadoPor: 'sub-teste',
      },
      new Date(),
    );
    const [evento] = await conexao.db
      .select()
      .from(eventosCartao)
      .where(eq(eventosCartao.veiculoId, VEICULOS.polo))
      .orderBy(desc(eventosCartao.executadoEm))
      .limit(1);
    expect(evento).toMatchObject({ acao: 'liberar', sucesso: true, executadoPor: 'sub-teste' });
    const [polo] = await conexao.db.select().from(veiculos).where(eq(veiculos.id, VEICULOS.polo));
    expect(polo!.cartaoStatus).toBe('liberado');
  });
});
