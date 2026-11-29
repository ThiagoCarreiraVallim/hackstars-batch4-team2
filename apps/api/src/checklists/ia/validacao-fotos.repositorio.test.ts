// Postgres real (DATABASE_URL_TESTE): cria um banco descartável com o seed simulado, para a
// fila não esbarrar nas fotos dos outros testes. Sem a variável: skipped. Nunca chama a AWS.
import { randomUUID } from 'node:crypto';
import { auditLog, checklistFotos } from '@frota/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria } from '../../__fixtures__/armazenamento';
import { criarBancoDescartavel, describeComBanco } from '../../__fixtures__/banco';
import { PESSOAS, VEICULOS } from '../../__fixtures__/cenario';
import { configTeste } from '../../__fixtures__/config';
import { EvidenciasService } from '../../armazenamento/evidencias.service';
import { SERVICO } from '../../auth/usuario-atual';
import { ChecklistsRepositorioDrizzle, type FotoNova } from '../checklists.repositorio';
import { criarChecklistSchema } from '../checklists.schema';
import { AvisoFoto } from './aviso-foto';
import {
  ClienteVisaoFalso,
  analisePainel,
  analiseVazia,
  analiseVeiculo,
} from './__fixtures__/cliente-visao-falso';
import { ValidacaoFotosRepositorioDrizzle } from './validacao-fotos.repositorio';
import { ValidacaoFotosService } from './validacao-fotos.service';

type Banco = Awaited<ReturnType<typeof criarBancoDescartavel>>;
type Conexao = ReturnType<Banco['conectar']>;

describeComBanco('ValidacaoFotosRepositorioDrizzle (Postgres real)', () => {
  let banco: Banco;
  let a: Conexao;
  let b: Conexao;
  const armazenamento = new ArmazenamentoMemoria();
  const evidencias = new EvidenciasService(armazenamento);

  beforeAll(async () => {
    banco = await criarBancoDescartavel('frota_teste_validacao_ia');
    a = banco.conectar();
    b = banco.conectar();
  }, 120_000);
  afterAll(async () => {
    await a?.sql.end();
    await b?.sql.end();
    await banco?.descartar();
  });

  /**
   * Checklist do Polo (seed: último checklist em 2026-11-24 com 17.890 km). Datas depois do seed
   * e antes de hoje: o reenvio (adicionarFoto) grava criado_em com o relógio real.
   */
  async function criarChecklist(fotos: [posicao: string, conteudo: string][], criadoEm: Date) {
    const checklists = new ChecklistsRepositorioDrizzle(a.db);
    const id = randomUUID();
    const gravadas: FotoNova[] = [];
    for (const [posicao, conteudo] of fotos) {
      const g = await evidencias.gravar('checklists', id, Buffer.from(conteudo), 'image/jpeg');
      gravadas.push({
        ...g,
        posicao,
        fotoExigidaId: null,
        capturadaEm: criadoEm,
        latitude: null,
        longitude: null,
      });
    }
    const {
      fotos: _f,
      km: _k,
      modeloId: _m,
      realizadoEm: _r,
      ...dados
    } = criarChecklistSchema.parse({
      veiculoId: VEICULOS.polo,
      condutorId: PESSOAS.thiago,
      origem: 'web',
    });
    await checklists.criar(
      {
        ...dados,
        id,
        km: 17_950,
        kmInformado: false,
        modelo: null,
        realizadoEm: criadoEm,
        fotos: gravadas,
        prazoSituacao: 'no_prazo',
        aprovacaoAte: null,
      },
      criadoEm,
    );
    return { id, checklists };
  }

  it('POST de 5 fotos fica pendente; o worker valida, audita, avisa e o reenvio tira a posição', async () => {
    const quando = new Date('2026-11-25T12:00:00Z');
    const { id, checklists } = await criarChecklist(
      [
        ['frente', 'db-frente'],
        ['lateral_direita', 'db-ld'],
        ['lateral_esquerda', 'db-le'],
        ['traseira', 'db-traseira'],
        ['painel_hodometro', 'db-painel'],
      ],
      quando,
    );
    const antes = await a.db
      .select()
      .from(checklistFotos)
      .where(eq(checklistFotos.checklistId, id));
    expect(antes.map((f) => f.validacaoIa)).toEqual(Array(5).fill('pendente'));

    const visao = new ClienteVisaoFalso()
      .programar('db-frente', analiseVeiculo('RQP-3E45'))
      .programar('db-ld', analiseVeiculo())
      .programar('db-le', analiseVeiculo())
      .programar('db-traseira', analiseVazia())
      .programar('db-painel', analisePainel('17.950 km'))
      .programar('db-traseira-2', analiseVeiculo('RQP3E45'));
    const fetch = vi.fn().mockResolvedValue(new Response('{}'));
    const aviso = new AvisoFoto({ url: 'http://agente', token: 'tok', fetch, log: vi.fn() });
    const repo = new ValidacaoFotosRepositorioDrizzle(a.db);
    const service = new ValidacaoFotosService(repo, visao, evidencias, aviso, configTeste());

    const agora = new Date('2026-11-25T12:01:00Z');
    expect(await service.processarLote(agora)).toEqual({ processadas: 3 });
    expect(fetch).not.toHaveBeenCalled();
    expect(await service.processarLote(agora)).toEqual({ processadas: 2 });
    expect(await service.processarLote(agora)).toEqual({ processadas: 0 });

    const depois = await a.db
      .select()
      .from(checklistFotos)
      .where(eq(checklistFotos.checklistId, id));
    const por = (p: string) => depois.find((f) => f.posicao === p)!;
    expect(por('traseira')).toMatchObject({
      validacaoIa: 'recusada',
      validacaoIaMotivo: 'A foto não mostra o veículo. Tire de novo mostrando a traseira.',
      validacaoIaTentativas: 1,
      validacaoIaProcessandoDesde: null,
      validacaoIaEm: agora,
    });
    expect(por('frente')).toMatchObject({ validacaoIa: 'aprovada', validacaoIaMotivo: 'ok' });
    expect(por('frente').validacaoIaDetalhe).toMatchObject({ placa_lida: 'RQP3E45' });
    expect(por('painel_hodometro').validacaoIaDetalhe).toMatchObject({
      km_lido: 17_950,
      km_anterior: 17_890,
      sha256: por('painel_hodometro').sha256,
      provedor: 'rekognition',
    });

    const auditoria = await a.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.acao, 'checklist.foto_validada_ia'), eq(auditLog.entidadeId, id)));
    expect(auditoria).toHaveLength(5);
    expect(auditoria.every((r) => r.atorId === 'sistema' && r.origem === 'sistema')).toBe(true);
    expect(
      auditoria.find((r) => (r.dados as { fotoId: string }).fotoId === por('traseira').id)!.dados,
    ).toEqual({
      fotoId: por('traseira').id,
      checklistId: id,
      situacao: 'recusada',
      codigos: ['sem_veiculo'],
      kmLido: null,
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const item = JSON.parse(fetch.mock.calls[0]![1].body).itens[0];
    expect(item).toMatchObject({
      id_evento: `checklist_foto_reprovada:${id}:${por('traseira').id}`,
      tipo: 'checklist_foto_reprovada',
      pessoa_id: PESSOAS.thiago,
      telefone: expect.stringMatching(/^\+55/),
      dados: { placa: 'RQP3E45', checklist_id: id, posicoes: ['traseira'] },
    });

    expect(await service.consultar(id, SERVICO)).toMatchObject({
      situacao: 'reprovada',
      pendenteDeFoto: true,
      fotosRefazer: ['traseira'],
    });

    // reenvio pelo POST /checklists/:id/fotos: foto nova pendente, validada como ok
    const g = await evidencias.gravar('checklists', id, Buffer.from('db-traseira-2'), 'image/jpeg');
    await checklists.adicionarFoto(id, {
      ...g,
      posicao: 'traseira',
      fotoExigidaId: null,
      capturadaEm: agora,
      latitude: null,
      longitude: null,
    });
    expect(await service.processarLote(new Date('2026-11-25T12:05:00Z'))).toEqual({
      processadas: 1,
    });
    expect(await service.consultar(id, SERVICO)).toMatchObject({
      situacao: 'ok',
      pendenteDeFoto: false,
      fotosRefazer: [],
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('duas instâncias não pegam a mesma foto; reserva vencida volta; retentativa e desistência', async () => {
    const criadoEm = new Date('2026-11-26T12:00:00Z');
    const { id } = await criarChecklist(
      ['frente', 'lateral_direita', 'lateral_esquerda', 'traseira', 'painel', 'extra'].map(
        (p) => [p, `concorrencia-${p}`] as [string, string],
      ),
      criadoEm,
    );
    const repoA = new ValidacaoFotosRepositorioDrizzle(a.db);
    const repoB = new ValidacaoFotosRepositorioDrizzle(b.db);
    const agora = new Date('2026-11-26T12:01:00Z');
    const [la, lb] = await Promise.all([repoA.reservar(agora, 3), repoB.reservar(agora, 3)]);
    const ids = [...la, ...lb].map((f) => f.id);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
    expect([...la, ...lb].every((f) => f.checklistId === id && f.tentativas === 1)).toBe(true);
    expect(await repoA.reservar(new Date('2026-11-26T12:05:00Z'), 3)).toEqual([]);

    // reserva de um worker que caiu vence em 5 min
    const [vencida] = await repoB.reservar(new Date('2026-11-26T12:06:01Z'), 1);
    expect(vencida).toMatchObject({ tentativas: 2 });

    // retentativa: só volta depois de proxima_em; desistiu: sai da fila
    await repoA.adiar(vencida!.id, new Date('2026-11-26T13:00:00Z'));
    const outra = la[0]!.id === vencida!.id ? la[1]! : la[0]!;
    await repoA.desistir({ ...outra, tentativas: 3 }, 'ia_indisponivel', agora);
    const depois = new Date('2026-11-26T12:30:00Z');
    expect((await repoA.reservar(depois, 10)).map((f) => f.id)).not.toContain(vencida!.id);
    const voltaram = await repoA.reservar(new Date('2026-11-26T13:00:00Z'), 10);
    expect(voltaram.map((f) => f.id)).toContain(vencida!.id);
    expect(
      (await repoA.reservar(new Date('2026-11-27T00:00:00Z'), 10)).map((f) => f.id),
    ).not.toContain(outra.id);
    const [parada] = await a.db
      .select()
      .from(checklistFotos)
      .where(eq(checklistFotos.id, outra.id));
    expect(parada).toMatchObject({ validacaoIa: 'pendente', validacaoIaMotivo: 'ia_indisponivel' });
    expect(await repoA.telefonePrincipal(randomUUID())).toBeNull();
    expect(await repoA.checklist(randomUUID())).toBeNull();
    expect(await repoA.contexto({ ...outra, checklistId: randomUUID() })).toBeNull();
  });
});
