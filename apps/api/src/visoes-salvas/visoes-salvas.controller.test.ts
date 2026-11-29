import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarAppModulo, TOKEN_SERVICO, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { CONFIG_VISAO, VisoesSalvasRepositorioFalso } from '../__fixtures__/visoes-salvas';
import { VisoesSalvasModule } from './visoes-salvas.module';
import { VisoesSalvasRepositorio } from './visoes-salvas.repositorio';

describe('VisoesSalvasController (HTTP)', () => {
  let t: AppModulo;
  let repo: VisoesSalvasRepositorioFalso;
  const ana = tokenPessoa('sub-ana', 'gestao_frota');
  const paulo = tokenPessoa('sub-paulo', 'gestao_frota');

  beforeAll(async () => {
    repo = new VisoesSalvasRepositorioFalso();
    t = await criarAppModulo(VisoesSalvasModule, [[VisoesSalvasRepositorio, repo]]);
  });
  afterAll(() => t.fechar());
  beforeEach(() => {
    repo.linhas.length = 0;
    t.auditoria.registrar.mockClear();
  });

  it('POST cria (201), GET lista só as próprias, mais recente primeiro, em snake_case', async () => {
    const r = await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: 'Diesel por cidade', config: CONFIG_VISAO })
      .expect(201);
    expect(r.body).toMatchObject({ nome: 'Diesel por cidade', config: CONFIG_VISAO });
    expect(r.body).toHaveProperty('criado_em');
    expect(r.body).toHaveProperty('atualizado_em');
    await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: 'Segunda', config: { ...CONFIG_VISAO, grafico: 'pizza' } })
      .expect(201);
    await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', paulo)
      .send({ nome: 'Do Paulo', config: CONFIG_VISAO })
      .expect(201);

    const lista = await t.http().get('/visoes-salvas').set('Authorization', ana).expect(200);
    expect(lista.body.map((v: { nome: string }) => v.nome)).toEqual([
      'Segunda',
      'Diesel por cidade',
    ]);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'visao_salva.criada',
        atorId: 'sub-ana',
        entidade: 'visao_salva',
        dados: { id: r.body.id, nome: 'Diesel por cidade' },
      }),
    );
  });

  it('nome repetido (sem caixa) → 409; config inválida → 400', async () => {
    await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: 'Minha', config: CONFIG_VISAO })
      .expect(201);
    const dup = await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: ' MINHA ', config: CONFIG_VISAO })
      .expect(409);
    expect(dup.body.message).toBe('Já existe uma visão com esse nome.');
    const ruim = await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: 'Outra', config: { ...CONFIG_VISAO, linhas: 'placa' } })
      .expect(400);
    expect(ruim.body.erros[0].campo).toBe('config.linhas');
    await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: '', config: CONFIG_VISAO })
      .expect(400);
  });

  it('limite de 50 por pessoa → 422', async () => {
    await t.http().get('/visoes-salvas').set('Authorization', ana).expect(200); // JIT da Ana
    const idAna = t.usuarios.linhas.find((u) => u.logtoId === 'sub-ana')!.id;
    for (let i = 0; i < 50; i++) await repo.criar(idAna, `V${i}`, CONFIG_VISAO);
    const r = await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: 'A mais', config: CONFIG_VISAO });
    expect(r.status).toBe(422);
    expect(r.body.message).toBe('Você já tem 50 visões salvas. Apague alguma para salvar outra.');
  });

  it('PUT atualiza a própria; de outra pessoa → 404; nome em uso → 409', async () => {
    const a = await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: 'A', config: CONFIG_VISAO });
    await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: 'B', config: CONFIG_VISAO });
    const r = await t
      .http()
      .put(`/visoes-salvas/${a.body.id}`)
      .set('Authorization', ana)
      .send({ config: { ...CONFIG_VISAO, grafico: 'linha' } })
      .expect(200);
    expect(r.body.config.grafico).toBe('linha');
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'visao_salva.atualizada' }),
    );
    await t
      .http()
      .put(`/visoes-salvas/${a.body.id}`)
      .set('Authorization', ana)
      .send({ nome: 'b' })
      .expect(409);
    await t
      .http()
      .put(`/visoes-salvas/${a.body.id}`)
      .set('Authorization', paulo)
      .send({ nome: 'Roubada' })
      .expect(404);
    await t
      .http()
      .put(`/visoes-salvas/${a.body.id}`)
      .set('Authorization', ana)
      .send({})
      .expect(400);
  });

  it('DELETE apaga a própria (204); de outra pessoa → 404', async () => {
    const a = await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', ana)
      .send({ nome: 'Apagar', config: CONFIG_VISAO });
    await t.http().delete(`/visoes-salvas/${a.body.id}`).set('Authorization', paulo).expect(404);
    await t.http().delete(`/visoes-salvas/${a.body.id}`).set('Authorization', ana).expect(204);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'visao_salva.apagada',
        dados: { id: a.body.id, nome: 'Apagar' },
      }),
    );
    await t.http().delete(`/visoes-salvas/${a.body.id}`).set('Authorization', ana).expect(404);
    await t.http().delete('/visoes-salvas/nao-uuid').set('Authorization', ana).expect(400);
  });

  it('só o gestor de frota monta visão própria (#127): os outros níveis e o serviço → 403', async () => {
    for (const token of [
      tokenPessoa('sub-gf', 'gestor_filial'),
      tokenPessoa('sub-c', 'condutor'),
      tokenPessoa('sub-d', 'diretoria'),
      TOKEN_SERVICO,
    ]) {
      const r = await t.http().get('/visoes-salvas').set('Authorization', token).expect(403);
      expect(r.body.message).toBe('Seu perfil não usa a visão personalizada.');
    }
    await t
      .http()
      .post('/visoes-salvas')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .send({ nome: 'X', config: CONFIG_VISAO })
      .expect(403);
  });
});
