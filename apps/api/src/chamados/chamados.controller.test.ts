import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fotoFalsa } from '../__fixtures__/armazenamento';
import { TOKEN_SERVICO, criarAppTeste, tokenPessoa, type AppTeste } from '../__fixtures__/app';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ChamadosRepositorioFalso } from '../__fixtures__/chamados';
import { AgenteClient } from '../lib/agente.client';
import { ChamadosRepositorio } from './chamados.repositorio';
import { AGENTE_CHAMADOS, MSG_CHAMADO_WHATSAPP_SEM_FOTO } from './chamados.service';

const GESTAO = tokenPessoa('sub-gestao', 'gestao_frota');
const CONDUTOR = tokenPessoa('sub-condutor', 'condutor');

describe('ChamadosController (HTTP)', () => {
  let t: AppTeste;
  const repo = new ChamadosRepositorioFalso();
  /** Servidor falso do agente (C1): grava o que recebeu. */
  const agenteFetch = vi.fn(
    async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(JSON.stringify({ aceitos: 1, ignorados: 0 }), { status: 200 }),
  );
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    repo.pessoas.set(PESSOAS.thiago, { nome: 'Condutor Teste', telefone: '+5566900000002' });
    t = await criarAppTeste({
      provedores: [
        [ChamadosRepositorio, repo],
        [
          AGENTE_CHAMADOS,
          new AgenteClient({
            url: 'http://agente.falso',
            notificacaoToken: 'token-c1',
            fetch: agenteFetch as unknown as typeof fetch,
          }),
        ],
      ],
    });
  });
  afterAll(() => t.app.close());

  it('POST no formato do agente (NovoChamado) e GET filtrado', async () => {
    const foto = await fotoFalsa();
    const corpo = {
      veiculo_id: VEICULOS.polo,
      aberto_por: PESSOAS.thiago,
      categoria: 'pneus',
      prioridade: 'alta',
      descricao: 'furou',
      foto,
      origem: 'whatsapp',
      id_mensagem: 'w2',
      atendimento_id: null,
    };
    const r = await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w2')
      .send(corpo)
      .expect(201);
    expect(r.body).toMatchObject({
      aberto_por: PESSOAS.thiago,
      canal: 'whatsapp',
      status: 'aberto',
      etapa: 'novo',
      tem_foto: true,
      protocolo: expect.stringMatching(/^OS-\d{8}-\d{4}$/),
      prazo_dias: 3,
      autor: { pessoa_id: PESSOAS.thiago, nome: 'Condutor Teste' },
      evidencias: [expect.objectContaining({ tipo: 'foto', sha256: foto.sha256 })],
      aberto_em: expect.any(String),
    });
    await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w2')
      .send(corpo)
      .expect(200);
    const lista = await http()
      .get(`/chamados?veiculo_id=${VEICULOS.polo}&aberto_por=${PESSOAS.thiago}&etapa=novo`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(lista.body).toHaveLength(1);
  });

  it('origem whatsapp sem foto é 400 com mensagem clara; web sem foto é 201', async () => {
    const corpo = {
      veiculo_id: VEICULOS.polo,
      aberto_por: PESSOAS.thiago,
      categoria: 'motor',
      descricao: 'barulho no motor',
    };
    const r = await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .set('Idempotency-Key', 'w-sem-foto')
      .send({ ...corpo, origem: 'whatsapp', id_mensagem: 'w-sem-foto', foto: null })
      .expect(400);
    expect(JSON.stringify(r.body)).toContain(MSG_CHAMADO_WHATSAPP_SEM_FOTO);
    const web = await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .send({ ...corpo, origem: 'web' })
      .expect(201);
    expect(web.body).toMatchObject({ canal: 'web', tem_foto: false, evidencias: [] });
  });

  it('foto com SHA-256 que não confere é 400; 6 evidências é 400; Pneu pelo app sem evidência é 400', async () => {
    const foto = await fotoFalsa();
    const base = { aberto_por: PESSOAS.thiago, categoria: 'x', descricao: 'y' };
    await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .send({ ...base, foto: { ...foto, sha256: 'f'.repeat(64) } })
      .expect(400);
    const ev = { ...foto, tipo: 'foto', nome: 'foto.jpg' };
    await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .send({ ...base, evidencias: [ev, ev, ev, ev, ev, ev] })
      .expect(400);
    const pneu = await http()
      .post('/chamados')
      .set('Authorization', TOKEN_SERVICO)
      .send({ ...base, categoria: 'Pneu', origem: 'formulario' })
      .expect(400);
    expect(pneu.body.message).toBe('Para Pneu, anexe ao menos uma foto, vídeo ou documento.');
  });

  it('GET /chamados/categorias e GET /chamados/:id', async () => {
    const cats = await http()
      .get('/chamados/categorias')
      .set('Authorization', CONDUTOR)
      .expect(200);
    expect(cats.body).toHaveLength(11);
    expect(cats.body[2]).toMatchObject({
      nome: 'Pneu',
      prazo_dias: 3,
      evidencia_obrigatoria: true,
    });
    const id = repo.linhas[0]!.id;
    const um = await http().get(`/chamados/${id}`).set('Authorization', GESTAO).expect(200);
    expect(um.body).toMatchObject({
      id,
      historico: [expect.objectContaining({ para_etapa: 'novo' })],
    });
    await http()
      .get('/chamados/b0000000-0000-4000-8000-000000000999')
      .set('Authorization', GESTAO)
      .expect(404);
  });

  it('PATCH: 403 sem chamados:gerir, 422 sem responsável, 409 novo → resolvido, 200 com aviso C1', async () => {
    const id = repo.linhas[0]!.id;
    await http()
      .patch(`/chamados/${id}`)
      .set('Authorization', CONDUTOR)
      .send({ status: 'em_tratamento', responsavel: 'Borracharia' })
      .expect(403);
    await http().patch(`/chamados/${id}`).set('Authorization', GESTAO).send({}).expect(400);
    await http()
      .patch(`/chamados/${id}`)
      .set('Authorization', GESTAO)
      .send({ responsavel: 'Fulano' })
      .expect(400);
    const r422 = await http()
      .patch(`/chamados/${id}`)
      .set('Authorization', GESTAO)
      .send({ status: 'em_tratamento' })
      .expect(422);
    expect(r422.body.message).toBe('Escolha o responsável antes de tratar.');
    const r409 = await http()
      .patch(`/chamados/${id}`)
      .set('Authorization', GESTAO)
      .send({ status: 'resolvido' })
      .expect(409);
    expect(r409.body.message).toBe('O chamado está novo e não pode ir para resolvido.');

    const ok = await http()
      .patch(`/chamados/${id}`)
      .set('Authorization', GESTAO)
      .send({ status: 'em_tratamento', responsavel: 'Borracharia' })
      .expect(200);
    expect(ok.body).toMatchObject({ etapa: 'em_tratamento', responsavel: 'Borracharia' });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'chamado.atualizado', entidadeId: id }),
    );
    expect(agenteFetch).toHaveBeenCalledTimes(1);
    const [url, init] = agenteFetch.mock.calls[0]!;
    expect(url).toBe('http://agente.falso/notificacoes');
    expect((init!.headers as Record<string, string>)['x-notificacao-token']).toBe('token-c1');
    expect(JSON.parse(String(init!.body))).toEqual({
      itens: [
        {
          id_evento: expect.stringMatching(new RegExp(`^chamado:${id}:`)),
          tipo: 'chamado_atualizado',
          pessoa_id: PESSOAS.thiago,
          telefone: '+5566900000002',
          dados: {
            protocolo: ok.body.protocolo,
            status: 'em_tratamento',
            responsavel: 'Borracharia',
          },
        },
      ],
    });

    agenteFetch.mockResolvedValueOnce(new Response('falhou', { status: 500 }));
    await http()
      .patch(`/chamados/${id}`)
      .set('Authorization', GESTAO)
      .send({ status: 'resolvido' })
      .expect(200);
  });

  it('#127: a diretoria não vê nem abre chamados; gestor de departamento e serviço seguem', async () => {
    const diretoria = tokenPessoa('sub-dir', 'diretoria');
    await http().get('/chamados').set('Authorization', diretoria).expect(403);
    await http().get('/chamados/categorias').set('Authorization', diretoria).expect(403);
    await http()
      .post('/chamados')
      .set('Authorization', diretoria)
      .send({ aberto_por: PESSOAS.thiago, categoria: 'x', descricao: 'y' })
      .expect(403);
    await http().get('/chamados').set('Authorization', TOKEN_SERVICO).expect(200);
    await http()
      .get('/chamados')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .expect(200);
  });

  it('arquivo da evidência: gestão baixa; condutor que não abriu e fora da área recebe 404', async () => {
    const c = repo.linhas[0]!;
    const ev = c.evidencias[0]!;
    const r = await http()
      .get(`/chamados/${c.id}/evidencias/${ev.id}/arquivo`)
      .set('Authorization', GESTAO)
      .expect(200);
    expect(r.headers['content-type']).toContain('image/jpeg');
    await http()
      .get(`/chamados/${c.id}/evidencias/${ev.id}/arquivo`)
      .set('Authorization', CONDUTOR)
      .expect(404);
  });
});
