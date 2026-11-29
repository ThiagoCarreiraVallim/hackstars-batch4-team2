import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { AgenteIdentidadeRepositorioFalso, IDS } from './__fixtures__/identidade';
import { AgenteIdentidadeModule } from './agente-identidade.module';
import { AgenteIdentidadeRepositorio } from './agente-identidade.repositorio';

describe('AgenteIdentidadeController (HTTP)', () => {
  let t: AppModulo;
  const repo = new AgenteIdentidadeRepositorioFalso();

  beforeAll(async () => {
    t = await criarAppModulo(AgenteIdentidadeModule, [[AgenteIdentidadeRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /agente/identidade em snake_case; só o token de serviço', async () => {
    await t.http().get('/agente/identidade?telefone=5566999990090').expect(401);
    await t
      .http()
      .get('/agente/identidade?telefone=5566999990090')
      .set('Authorization', tokenPessoa('sub-x', 'admin_ti'))
      .expect(403);
    const r = await t
      .http()
      .get('/agente/identidade?telefone=5566999990004')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body).toEqual({
      tipo: 'usuario',
      usuario_id: IDS.gestora,
      condutor_id: IDS.condutorGestora,
      papeis: ['gestor_filial'],
      nome_curto: 'Ana',
      consentimento: true,
    });
    const invalido = await t
      .http()
      .get('/agente/identidade?telefone=12')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
    expect(invalido.body.erros[0].campo).toBe('telefone');
  });

  it('POST /agente/consentimento grava e revoga; 404 para inativo', async () => {
    await t
      .http()
      .post('/agente/consentimento')
      .set('Authorization', tokenPessoa('sub-diretora', 'diretoria'))
      .send({ usuario_id: IDS.diretora, aceito: true })
      .expect(403);
    const sim = await t
      .http()
      .post('/agente/consentimento')
      .set('Authorization', TOKEN_SERVICO)
      .send({ usuario_id: IDS.diretora, aceito: true })
      .expect(200);
    expect(sim.body).toMatchObject({ usuario_id: IDS.diretora, consentimento: true });
    expect(sim.body.consentimento_em).toEqual(expect.any(String));
    const sair = await t
      .http()
      .post('/agente/consentimento')
      .set('Authorization', TOKEN_SERVICO)
      .send({ usuario_id: IDS.diretora, aceito: false })
      .expect(200);
    expect(sair.body).toMatchObject({ consentimento: false, consentimento_em: null });
    await t
      .http()
      .post('/agente/consentimento')
      .set('Authorization', TOKEN_SERVICO)
      .send({ usuario_id: IDS.suspenso, aceito: true })
      .expect(404);
    await t
      .http()
      .post('/agente/consentimento')
      .set('Authorization', TOKEN_SERVICO)
      .send({ usuario_id: 'x' })
      .expect(400);
  });

  it('POST /agente/perguntas audita sem texto (204)', async () => {
    t.auditoria.registrar.mockClear();
    await t
      .http()
      .post('/agente/perguntas')
      .set('Authorization', TOKEN_SERVICO)
      .send({ usuario_id: IDS.gestora, tamanho: 30, ferramentas: ['gastos_mes'] })
      .expect(204);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'agente.pergunta',
        dados: { canal: 'whatsapp', tamanho: 30, ferramentas: ['gastos_mes'] },
      }),
    );
    await t
      .http()
      .post('/agente/perguntas')
      .set('Authorization', TOKEN_SERVICO)
      .send({ usuario_id: IDS.gestora, tamanho: 1, ferramentas: ['com espaço'] })
      .expect(400);
    await t
      .http()
      .post('/agente/perguntas')
      .set('Authorization', tokenPessoa())
      .send({ usuario_id: IDS.gestora, tamanho: 1 })
      .expect(403);
  });
});
