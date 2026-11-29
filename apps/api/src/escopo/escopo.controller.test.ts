import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import { UsuariosRepositorio } from '../auth/usuarios.repositorio';
import { EscopoModule } from './escopo.module';
import { EscopoRepositorio } from './escopo.repositorio';

const F1 = '7a000000-0000-4000-8000-000000000001';
const D1 = 'd1000000-0000-4000-8000-000000000001';
const GESTOR = {
  id: 'u-alvo',
  logtoId: 'sub-gil',
  papel: 'gestor_filial',
  papeisLogto: ['gestor_filial'],
};

describe('EscopoController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    gestoresFilial: vi.fn().mockResolvedValue([
      {
        usuarioId: GESTOR.id.length ? '00000000-0000-4000-8000-000000000009' : '',
        logtoId: 'sub-gil',
        nome: 'Gil',
        filial: { id: F1, nome: 'Sinop' },
        departamentos: [{ id: D1, nome: 'Serviços', ativo: true }],
      },
    ]),
    usuarioPorLogtoId: vi.fn(async (id: string) => (id === 'sub-gil' ? { ...GESTOR } : null)),
    setoresDoUsuario: vi.fn().mockResolvedValue([{ id: D1, nome: 'Serviços', ativo: true }]),
    departamentosPorIds: vi.fn(async (ids: string[]) =>
      ids.map((id) => ({ id, nome: 'Serviços', ativo: true })),
    ),
    substituirSetores: vi.fn().mockResolvedValue(undefined),
    opcoesFiliais: vi.fn().mockResolvedValue([{ id: F1, nome: 'Sinop' }]),
    opcoesDepartamentos: vi.fn().mockResolvedValue([{ id: D1, nome: 'Serviços' }]),
  };
  const frota = tokenPessoa('sub-ana', 'gestao_frota');

  beforeAll(async () => {
    // gestor de filial já conhecido: filial Sinop e o setor Serviços (usuario_departamentos)
    const usuarios = new UsuariosRepositorioFalso();
    const gil = await usuarios.salvarDoLogto({
      logtoId: 'sub-gil',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: F1,
    });
    usuarios.departamentos.set(gil.id, [D1]);
    t = await criarAppModulo(EscopoModule, [
      [EscopoRepositorio, repo],
      [UsuariosRepositorio, usuarios],
    ]);
  });
  afterAll(() => t.fechar());

  it('exige autenticação', async () => {
    await t.http().get('/gestores-filial').expect(401);
    await t.http().get('/me/escopo').expect(401);
  });

  it('GET /gestores-filial em snake_case, com filtro por filial', async () => {
    const r = await t
      .http()
      .get(`/gestores-filial?filial_id=${F1}`)
      .set('Authorization', frota)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      logto_id: 'sub-gil',
      filial: { id: F1, nome: 'Sinop' },
      departamentos: [{ id: D1, nome: 'Serviços', ativo: true }],
    });
    expect(repo.gestoresFilial).toHaveBeenCalledWith(F1);
    await t.http().get('/gestores-filial?filial_id=x').set('Authorization', frota).expect(400);
    await t
      .http()
      .get('/gestores-filial')
      .set('Authorization', tokenPessoa('sub-gil', 'gestor_filial'))
      .expect(403);
    await t.http().get('/gestores-filial').set('Authorization', TOKEN_SERVICO).expect(403);
  });

  it('GET /usuarios/:logtoId/departamentos', async () => {
    const r = await t
      .http()
      .get('/usuarios/sub-gil/departamentos')
      .set('Authorization', frota)
      .expect(200);
    expect(r.body).toEqual([{ id: D1, nome: 'Serviços', ativo: true }]);
    await t
      .http()
      .get('/usuarios/nao-existe/departamentos')
      .set('Authorization', frota)
      .expect(404);
  });

  it('PUT /usuarios/:logtoId/departamentos grava e audita; vazio e não-gestor dão 422', async () => {
    await t
      .http()
      .put('/usuarios/sub-gil/departamentos')
      .set('Authorization', frota)
      .send({ departamento_ids: [D1] })
      .expect(200);
    expect(repo.substituirSetores).toHaveBeenCalledWith('u-alvo', [D1], 'sub-ana');
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'usuario.setores_definidos' }),
    );

    const vazio = await t
      .http()
      .put('/usuarios/sub-gil/departamentos')
      .set('Authorization', frota)
      .send({ departamento_ids: [] })
      .expect(422);
    expect(vazio.body.message).toBe('Escolha pelo menos um setor.');

    repo.usuarioPorLogtoId.mockResolvedValueOnce({
      ...GESTOR,
      papel: 'condutor',
      papeisLogto: ['condutor'],
    });
    await t
      .http()
      .put('/usuarios/sub-gil/departamentos')
      .set('Authorization', frota)
      .send({ departamento_ids: [D1] })
      .expect(422);

    await t
      .http()
      .put('/usuarios/sub-gil/departamentos')
      .set('Authorization', frota)
      .send({ departamento_ids: ['nao-uuid'] })
      .expect(400);
    await t
      .http()
      .put('/usuarios/sub-gil/departamentos')
      .set('Authorization', tokenPessoa('sub-gil', 'gestor_filial'))
      .send({ departamento_ids: [D1] })
      .expect(403);
  });

  it('GET /me/escopo: gestão de frota e serviço sem restrição', async () => {
    for (const auth of [frota, TOKEN_SERVICO]) {
      const r = await t.http().get('/me/escopo').set('Authorization', auth).expect(200);
      expect(r.body).toMatchObject({
        empresa_ids: null,
        filial_ids: null,
        departamento_ids: null,
      });
    }
  });

  it('GET /me/escopo: gestor de filial com setor vê só a área dele', async () => {
    const r = await t
      .http()
      .get('/me/escopo')
      .set('Authorization', tokenPessoa('sub-gil', 'gestor_filial'))
      .expect(200);
    expect(r.body).toEqual({
      empresa_ids: null,
      filial_ids: [F1],
      departamento_ids: [D1],
      filiais: [{ id: F1, nome: 'Sinop' }],
      departamentos: [{ id: D1, nome: 'Serviços' }],
    });
    expect(repo.opcoesDepartamentos).toHaveBeenLastCalledWith([D1]);
  });
});
