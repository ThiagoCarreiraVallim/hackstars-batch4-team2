import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { AgenteAssinaturasRepositorioFalso } from './__fixtures__/assinaturas';
import { AgenteAssinaturasModule } from './agente-assinaturas.module';
import { AgenteAssinaturasRepositorio } from './agente-assinaturas.repositorio';

describe('AgenteAssinaturasController (HTTP)', () => {
  let t: AppModulo;
  const repo = new AgenteAssinaturasRepositorioFalso();
  const gestora = tokenPessoa('sub-ana', 'gestor_filial');

  beforeAll(async () => {
    t = await criarAppModulo(AgenteAssinaturasModule, [[AgenteAssinaturasRepositorio, repo]]);
    const u = await t.usuarios.salvarDoLogto({
      logtoId: 'sub-ana',
      papeisLogto: ['gestor_filial'],
    });
    repo.usuario(u.id, { papeis: ['gestor_filial'], consentimento: false });
  });
  afterAll(() => t.fechar());

  it('GET em snake_case para a própria pessoa; token de serviço = 403', async () => {
    await t.http().get('/agente/assinaturas').expect(401);
    await t.http().get('/agente/assinaturas').set('Authorization', TOKEN_SERVICO).expect(403);
    const r = await t.http().get('/agente/assinaturas').set('Authorization', gestora).expect(200);
    expect(r.body.whatsapp).toEqual({ telefone: true, consentimento: false });
    expect(r.body.assinaturas[0]).toEqual({
      tipo: 'semanal_filial',
      titulo: 'Resumo semanal da filial',
      descricao: expect.any(String),
      ativo: false,
      horario: '08:00',
      dia: 1,
      agenda: 'Toda segunda às 08:00',
      disponivel: true,
      ultimo_envio_em: null,
    });
  });

  it('PUT assina e cancela; corpo inválido = 400; tipo fora do papel = 403', async () => {
    const ligado = await t
      .http()
      .put('/agente/assinaturas')
      .set('Authorization', gestora)
      .send({ itens: [{ tipo: 'semanal_filial', ativo: true, horario: '07:30' }] })
      .expect(200);
    expect(ligado.body.assinaturas[0]).toMatchObject({
      ativo: true,
      horario: '07:30',
      agenda: 'Toda segunda às 07:30',
    });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'agente_assinatura.alterada', atorId: 'sub-ana' }),
    );
    const desligado = await t
      .http()
      .put('/agente/assinaturas')
      .set('Authorization', gestora)
      .send({ itens: [{ tipo: 'semanal_filial', ativo: false }] })
      .expect(200);
    expect(desligado.body.assinaturas[0].ativo).toBe(false);

    await t
      .http()
      .put('/agente/assinaturas')
      .set('Authorization', gestora)
      .send({ itens: [{ tipo: 'semanal_filial', ativo: true, dia: 9 }] })
      .expect(400);
    await t
      .http()
      .put('/agente/assinaturas')
      .set('Authorization', gestora)
      .send({ itens: [{ tipo: 'mensal_diretoria', ativo: true }] })
      .expect(403);
    await t
      .http()
      .put('/agente/assinaturas')
      .set('Authorization', TOKEN_SERVICO)
      .send({ itens: [{ tipo: 'semanal_filial', ativo: false }] })
      .expect(403);
  });
});
