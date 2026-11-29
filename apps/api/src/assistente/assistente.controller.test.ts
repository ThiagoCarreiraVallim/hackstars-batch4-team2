import type { AddressInfo } from 'node:net';
import { LIMITE_PERGUNTAS_CHAT } from '@frota/domain';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AgenteChatFalso,
  AssistenteConversasRepositorioFalso,
  TURNO_OK,
  quadro,
} from '../__fixtures__/assistente';
import { ENV_TESTE } from '../__fixtures__/config';
import { criarAppModulo, TOKEN_SERVICO, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { AssinadorDelegado } from '../auth/token-delegado';
import { AgenteErro } from '../lib/agente.client';
import { AgenteChatClient } from './agente-chat.client';
import { AssistenteConversasRepositorio } from './assistente.repositorio';
import { AssistenteModule } from './assistente.module';
import { MSG_LIMITE } from './assistente.service';

const assinador = new AssinadorDelegado(ENV_TESTE.API_SERVICE_TOKEN);
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ate(condicao: () => boolean, ms = 2000) {
  const fim = Date.now() + ms;
  while (!condicao()) {
    if (Date.now() > fim) throw new Error('condição não chegou');
    await esperar(5);
  }
}

describe('AssistenteController (HTTP)', () => {
  let t: AppModulo;
  let repo: AssistenteConversasRepositorioFalso;
  let agente: AgenteChatFalso;
  const ana = tokenPessoa('sub-ana', 'gestor_filial');
  const paulo = tokenPessoa('sub-paulo', 'diretoria');

  beforeAll(async () => {
    repo = new AssistenteConversasRepositorioFalso();
    agente = new AgenteChatFalso();
    t = await criarAppModulo(AssistenteModule, [
      [AssistenteConversasRepositorio, repo],
      [AgenteChatClient, agente],
    ]);
  });
  afterAll(() => t.fechar());
  beforeEach(() => {
    repo.linhas.length = 0;
    agente.turnos.length = 0;
    agente.historicos.length = 0;
    agente.pedacos = TURNO_OK;
    agente.segurar = false;
    agente.falharNoMeio = false;
    agente.erro = null;
    agente.ligado = true;
    t.auditoria.registrar.mockClear();
  });

  const idDe = (logtoId: string) => t.usuarios.linhas.find((u) => u.logtoId === logtoId)!.id;

  it('POST /assistente/chat sem conversa: cria, troca pelo token delegado e repassa o SSE', async () => {
    const r = await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', ana)
      .send({ mensagem: '  quanto gastamos de diesel em outubro?  ' })
      .buffer(true)
      .parse((res, fim) => {
        let texto = '';
        res.on('data', (c: Buffer) => (texto += c.toString()));
        res.on('end', () => fim(null, texto));
      })
      .expect(200);
    expect(r.headers['content-type']).toBe('text/event-stream; charset=utf-8');
    expect(r.headers['cache-control']).toBe('no-cache, no-transform');
    expect(r.headers['x-accel-buffering']).toBe('no');
    expect(r.body).toBe(TURNO_OK.join(''));

    const [conversa] = repo.linhas;
    expect(conversa).toMatchObject({
      usuarioId: idDe('sub-ana'),
      titulo: 'quanto gastamos de diesel em outubro?',
    });
    const [turno] = agente.turnos;
    expect(turno!.corpo).toEqual({
      conversaId: conversa!.id,
      mensagem: 'quanto gastamos de diesel em outubro?',
    });
    // o agente recebe o token delegado da própria pessoa, nunca o Bearer do Logto
    const delegado = await assinador.verificar(turno!.token);
    expect(delegado).toMatchObject({
      usuarioId: idDe('sub-ana'),
      logtoId: 'sub-ana',
      papel: 'gestor_filial',
      delegado: true,
    });
    expect(r.body).not.toContain(turno!.token);

    const eventos = t.auditoria.registrar.mock.calls
      .map(([e]) => e)
      .filter((e) => e.acao.startsWith('assistente'));
    expect(eventos.map((e) => e.acao)).toEqual([
      'assistente_conversa.criada',
      'assistente.pergunta',
    ]);
    const pergunta = eventos[1];
    expect(pergunta).toMatchObject({
      atorId: 'sub-ana',
      entidade: 'assistente_conversa',
      entidadeId: conversa!.id,
      dados: {
        canal: 'web',
        retomada: false,
        tamanho: 37,
        ferramentas: ['gastos_por_periodo'],
        status: 'completed',
      },
    });
    expect(JSON.stringify(t.auditoria.registrar.mock.calls)).not.toContain('diesel');
  });

  it('conversa existente: retomada pelo botão segue na mesma conversa', async () => {
    const c = await repo.criar(await garantirId(ana), 'aprova');
    agente.pedacos = [quadro('done', { status: 'completed', durationMs: 1, ferramentas: [] })];
    await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', ana)
      .send({ conversa_id: c.id, retomada: { aprovado: true } })
      .expect(200);
    expect(agente.turnos[0]!.corpo).toEqual({ conversaId: c.id, retomada: { aprovado: true } });
    expect(repo.linhas).toHaveLength(1);
    expect(t.auditoria.registrar.mock.calls.at(-1)![0].dados).toMatchObject({
      retomada: true,
      tamanho: 0,
    });
  });

  async function garantirId(token: string) {
    await t.http().get('/assistente/conversas').set('Authorization', token).expect(200);
    return idDe(token.split(':')[1]!);
  }

  it('a conversa de outra pessoa é 404 (no chat e no histórico) e o agente nem é chamado', async () => {
    const daAna = await repo.criar(await garantirId(ana), 'diesel');
    await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', paulo)
      .send({ conversa_id: daAna.id, mensagem: 'e aí?' })
      .expect(404);
    await t.http().get(`/assistente/conversas/${daAna.id}`).set('Authorization', paulo).expect(404);
    expect(agente.turnos).toEqual([]);
    expect(agente.historicos).toEqual([]);
  });

  it('GET /assistente/conversas lista só as próprias, mais recente primeiro', async () => {
    const dono = await garantirId(ana);
    await repo.criar(dono, 'primeira');
    await repo.criar(await garantirId(paulo), 'do paulo');
    await repo.criar(dono, 'segunda');
    const r = await t.http().get('/assistente/conversas').set('Authorization', ana).expect(200);
    expect(r.body.map((c: { titulo: string }) => c.titulo)).toEqual(['segunda', 'primeira']);
    expect(Object.keys(r.body[0]).sort()).toEqual(['atualizado_em', 'criado_em', 'id', 'titulo']);
  });

  it('GET /assistente/conversas/:id traz as falas do agente com o token da dona', async () => {
    const c = await repo.criar(await garantirId(ana), 'diesel');
    const artefato = {
      toolCallId: 'c1',
      kind: 'metric',
      title: 'Gasto',
      value: 1,
      unit: 'centavos',
    };
    agente.historicoResposta = {
      conversa_id: c.id,
      mensagens: [
        { id: 'h', papel: 'usuario', texto: 'diesel?' },
        { id: 'a', papel: 'assistente', texto: 'R$ 0,01.', artefatos: [artefato as never] },
      ],
      pendente: null,
    };
    const r = await t
      .http()
      .get(`/assistente/conversas/${c.id}`)
      .set('Authorization', ana)
      .expect(200);
    agente.historicoResposta = null;
    expect(r.body).toMatchObject({ id: c.id, titulo: 'diesel', pendente: null });
    expect(r.body).toHaveProperty('criado_em');
    // o artefato vai como no evento `artifact` (camelCase), sem o SnakeCaseInterceptor
    expect(r.body.mensagens[1].artefatos).toEqual([artefato]);
    const [h] = agente.historicos;
    expect(h!.conversaId).toBe(c.id);
    expect((await assinador.verificar(h!.token)).usuarioId).toBe(idDe('sub-ana'));
  });

  it('agente fora no histórico = 502', async () => {
    const c = await repo.criar(await garantirId(ana), 'diesel');
    agente.erro = new AgenteErro(502, 'Assistente indisponível.');
    await t.http().get(`/assistente/conversas/${c.id}`).set('Authorization', ana).expect(502);
  });

  it.each([
    ['token de serviço', TOKEN_SERVICO],
    ['condutor', tokenPessoa('sub-joao', 'condutor')],
    ['prestador (papel legado do #127)', tokenPessoa('sub-oficina', 'prestador')],
    ['financeiro (papel legado do #127)', tokenPessoa('sub-fin', 'financeiro')],
  ])('%s não usa o assistente (403)', async (_quem, token) => {
    await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', token)
      .send({ mensagem: 'oi' })
      .expect(403);
    await t.http().get('/assistente/conversas').set('Authorization', token).expect(403);
    expect(agente.turnos).toEqual([]);
  });

  it('o próprio token delegado não reabre o chat (403)', async () => {
    const id = await garantirId(ana);
    const { token } = await assinador.assinar({
      usuarioId: id,
      logtoId: 'sub-ana',
      nome: null,
      papel: 'gestor_filial',
      papeis: ['gestor_filial'],
      escopos: [],
      filialId: null,
      departamentoIds: [],
      condutorId: null,
    });
    await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ mensagem: 'oi' })
      .expect(403);
  });

  it.each([
    [{}],
    [{ mensagem: 'oi', retomada: { aprovado: true }, conversa_id: crypto.randomUUID() }],
    [{ retomada: { aprovado: true } }],
    [{ mensagem: 'x'.repeat(2001) }],
    [{ mensagem: 'oi', usuario_id: crypto.randomUUID() }],
  ])('corpo inválido = 400 (%j)', async (corpo) => {
    await t.http().post('/assistente/chat').set('Authorization', ana).send(corpo).expect(400);
    expect(agente.turnos).toEqual([]);
  });

  it(`limite de ${LIMITE_PERGUNTAS_CHAT} perguntas por 10 minutos; o sim/não não conta`, async () => {
    const quem = tokenPessoa('sub-limite', 'diretoria');
    const c = await repo.criar(await garantirId(quem), 'x');
    for (let i = 0; i < LIMITE_PERGUNTAS_CHAT; i++) {
      await t
        .http()
        .post('/assistente/chat')
        .set('Authorization', quem)
        .send({ conversa_id: c.id, mensagem: `pergunta ${i}` })
        .expect(200);
    }
    const r = await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', quem)
      .send({ conversa_id: c.id, mensagem: 'mais uma' })
      .expect(429);
    expect(r.body.message).toBe(MSG_LIMITE);
    await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', quem)
      .send({ conversa_id: c.id, retomada: { aprovado: false } })
      .expect(200);
  });

  it('erros do agente antes do stream viram status; a conversa nova não fica vazia na lista', async () => {
    agente.erro = new AgenteErro(502, 'Assistente indisponível.');
    await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', ana)
      .send({ mensagem: 'oi' })
      .expect(502);
    expect(repo.linhas).toEqual([]);

    const c = await repo.criar(await garantirId(ana), 'x');
    agente.erro = new AgenteErro(409, 'Não há confirmação esperando nesta conversa.');
    await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', ana)
      .send({ conversa_id: c.id, retomada: { aprovado: true } })
      .expect(409);
    expect(repo.linhas.map((l) => l.id)).toEqual([c.id]);
  });

  it('sem AGENTE_CHAT_TOKEN = 503', async () => {
    agente.ligado = false;
    await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', ana)
      .send({ mensagem: 'oi' })
      .expect(503);
  });

  it('agente que cai no meio: a API fecha o turno (error + done) e audita o erro', async () => {
    agente.pedacos = [TURNO_OK[0]!];
    agente.falharNoMeio = true;
    const r = await t
      .http()
      .post('/assistente/chat')
      .set('Authorization', ana)
      .send({ mensagem: 'oi' })
      .expect(200);
    expect(r.text).toContain('event: error');
    expect(r.text.trimEnd().split('\n\n').at(-1)).toContain('event: done');
    expect(t.auditoria.registrar.mock.calls.at(-1)![0].dados).toMatchObject({ status: 'error' });
  });

  it('o navegador fecha o stream: o pedido ao agente é abortado e o turno vira cancelado', async () => {
    agente.segurar = true;
    const servidor = t.app.getHttpServer();
    await new Promise<void>((ok) => servidor.listen(0, ok));
    try {
      const { port } = servidor.address() as AddressInfo;
      const navegador = new AbortController();
      const res = await fetch(`http://127.0.0.1:${port}/assistente/chat`, {
        method: 'POST',
        headers: { authorization: ana, 'content-type': 'application/json' },
        body: JSON.stringify({ mensagem: 'quanto de diesel?' }),
        signal: navegador.signal,
      });
      expect(res.status).toBe(200);
      const leitor = res.body!.getReader();
      const { value } = await leitor.read();
      expect(new TextDecoder().decode(value)).toContain('event: start');
      navegador.abort();
      await ate(() => agente.turnos[0]?.signal.aborted === true);
      const pergunta = () =>
        t.auditoria.registrar.mock.calls.find(([e]) => e.acao === 'assistente.pergunta')?.[0];
      await ate(() => pergunta() !== undefined);
      expect(pergunta().dados).toMatchObject({ status: 'cancelado' });
    } finally {
      await new Promise((ok) => servidor.close(ok));
    }
  });
});
