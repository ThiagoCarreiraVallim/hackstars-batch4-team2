import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { EscopoModule } from './escopo.module';
import { EscopoRepositorio } from './escopo.repositorio';

const F1 = '7a000000-0000-4000-8000-000000000001';
const SERVICOS = { id: '7a000000-0000-4000-8000-0000000000d1', nome: 'Serviços', ativo: true };

describe('EscopoController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    gestoresFilial: vi.fn().mockResolvedValue([
      {
        usuarioId: '00000000-0000-4000-8000-000000000001',
        logtoId: 'sub-gestor',
        nome: 'Gestor Simulado',
        filial: { id: F1, nome: 'Sinop' },
        departamentos: [SERVICOS],
      },
    ]),
    usuarioPorLogtoId: vi.fn(async (id: string) =>
      id === 'sub-gestor'
        ? { id: '00000000-0000-4000-8000-000000000001', papel: 'gestor_filial', papeisLogto: [] }
        : { id: '00000000-0000-4000-8000-000000000002', papel: 'condutor', papeisLogto: [] },
    ),
    setoresDoUsuario: vi.fn().mockResolvedValue([SERVICOS]),
    departamentosPorIds: vi.fn().mockResolvedValue([SERVICOS]),
    definirSetores: vi.fn().mockResolvedValue(undefined),
    filiais: vi.fn().mockResolvedValue([{ id: F1, nome: 'Sinop' }]),
    departamentos: vi.fn().mockResolvedValue([{ id: SERVICOS.id, nome: 'Serviços' }]),
  };

  beforeAll(async () => {
    t = await criarAppModulo(EscopoModule, [[EscopoRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /gestores-filial em snake_case; sem permissão = 403', async () => {
    const r = await t
      .http()
      .get(`/gestores-filial?filial_id=${F1}`)
      .set('Authorization', tokenPessoa('sub-ana'))
      .expect(200);
    expect(r.body[0]).toMatchObject({
      usuario_id: expect.any(String),
      logto_id: 'sub-gestor',
      filial: { id: F1 },
      departamentos: [{ id: SERVICOS.id, ativo: true }],
    });
    await t
      .http()
      .get('/gestores-filial')
      .set('Authorization', tokenPessoa('sub-g', 'gestor_filial'))
      .expect(403);
    await t.http().get('/gestores-filial').set('Authorization', TOKEN_SERVICO).expect(403);
  });

  it('GET e PUT /usuarios/:logtoId/departamentos', async () => {
    await t
      .http()
      .get('/usuarios/sub-gestor/departamentos')
      .set('Authorization', tokenPessoa('sub-ana'))
      .expect(200, [SERVICOS]);
    const r = await t
      .http()
      .put('/usuarios/sub-gestor/departamentos')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ departamento_ids: [SERVICOS.id] })
      .expect(200);
    expect(r.body).toEqual([SERVICOS]);
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'usuario.setores_definidos', atorId: 'sub-ana' }),
    );
  });

  it('PUT vazio ou para quem não é gestor = 422; id inválido = 400', async () => {
    const vazio = await t
      .http()
      .put('/usuarios/sub-gestor/departamentos')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ departamento_ids: [] })
      .expect(422);
    expect(vazio.body.message).toBe('Escolha pelo menos um setor.');
    const naoGestor = await t
      .http()
      .put('/usuarios/sub-condutor/departamentos')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ departamento_ids: [SERVICOS.id] })
      .expect(422);
    expect(naoGestor.body.message).toBe('Só gestor de filial acompanha setores.');
    await t
      .http()
      .put('/usuarios/sub-gestor/departamentos')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ departamento_ids: ['x'] })
      .expect(400);
  });

  it('GET /me/escopo: gestão de frota sem restrição; gestor com a filial dele', async () => {
    const frota = await t
      .http()
      .get('/me/escopo')
      .set('Authorization', tokenPessoa('sub-ana'))
      .expect(200);
    expect(frota.body).toMatchObject({
      empresa_ids: null,
      filial_ids: null,
      departamento_ids: null,
    });

    const gestor = await t.usuarios.salvarDoLogto({
      logtoId: 'sub-sinop',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: F1,
    });
    t.usuarios.setores.set(gestor.id, [SERVICOS.id]);
    const r = await t
      .http()
      .get('/me/escopo')
      .set('Authorization', tokenPessoa('sub-sinop', 'gestor_filial'))
      .expect(200);
    expect(r.body).toMatchObject({
      filial_ids: [F1],
      departamento_ids: [SERVICOS.id],
      departamentos: [{ id: SERVICOS.id, nome: 'Serviços' }],
    });
  });
});
