import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { FILIAL_SINOP, VeiculosRepositorioFalso } from '../__fixtures__/veiculos';
import { VeiculosRepositorio } from '../veiculos/veiculos.repositorio';
import { EstruturaModule } from './estrutura.module';
import { EstruturaRepositorio } from './estrutura.repositorio';

const AGORA = new Date('2026-11-28T12:00:00Z');
const SINOP = {
  id: FILIAL_SINOP,
  empresaId: null,
  nome: 'Sinop',
  cidade: 'Sinop',
  uf: 'MT',
  veiculos: 1,
  simulado: true,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};

const DEP = {
  id: 'd1000000-0000-4000-8000-000000000001',
  codigo: 'servicos',
  nome: 'Serviços',
  ativo: true,
  pessoas: 2,
  veiculos: 3,
};

describe('EstruturaController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    empresas: vi.fn().mockResolvedValue([
      {
        id: 'e1000000-0000-4000-8000-000000000001',
        codigo: 'amazonia',
        nome: 'Amazônia Máquinas',
        filiais: 2,
        veiculos: 5,
        simulado: true,
      },
    ]),
    empresaPorId: vi.fn().mockResolvedValue(null),
    filiais: vi.fn().mockResolvedValue([SINOP]),
    filialPorId: vi.fn(async (id: string) => (id === FILIAL_SINOP ? SINOP : null)),
    criarFilial: vi.fn(async () => SINOP),
    atualizarFilial: vi.fn(),
    departamentos: vi.fn().mockResolvedValue([]),
    departamentoPorId: vi.fn(async (id: string) => (id === DEP.id ? { ...DEP } : null)),
    departamentoPorNome: vi.fn().mockResolvedValue(null),
    codigosDepartamento: vi.fn().mockResolvedValue([]),
    criarDepartamento: vi.fn(async (d: { codigo: string; nome: string }) => ({ ...DEP, ...d })),
    atualizarDepartamento: vi.fn(async (_id: string, d: object) => ({ ...DEP, ...d })),
    subunidades: vi.fn().mockResolvedValue([]),
    subunidadePorId: vi.fn(),
    criarSubunidade: vi.fn(),
    atualizarSubunidade: vi.fn(),
  };

  beforeAll(async () => {
    t = await criarAppModulo(EstruturaModule, [
      [EstruturaRepositorio, repo],
      [VeiculosRepositorio, new VeiculosRepositorioFalso()],
    ]);
  });
  afterAll(() => t.fechar());

  it('GET /filiais no formato do agente (snake_case, com contagem)', async () => {
    await t.http().get('/filiais').expect(401);
    const r = await t
      .http()
      .get('/filiais?busca=sin')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      id: FILIAL_SINOP,
      nome: 'Sinop',
      uf: 'MT',
      veiculos: 1,
      empresa_id: null,
    });
    expect(repo.filiais).toHaveBeenCalledWith({ busca: 'sin' }, { vazio: false });
  });

  it('GET /filiais/:id e /filiais/:id/veiculos', async () => {
    await t.http().get(`/filiais/${FILIAL_SINOP}`).set('Authorization', TOKEN_SERVICO).expect(200);
    await t
      .http()
      .get('/filiais/7a000000-0000-4000-8000-000000000999')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
    const r = await t
      .http()
      .get(`/filiais/${FILIAL_SINOP}/veiculos`)
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body.map((v: { placa: string }) => v.placa)).toEqual(['RQP3E45']);
    await t
      .http()
      .get('/filiais/7a000000-0000-4000-8000-000000000999/veiculos')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
  });

  it('empresas, departamentos e subunidades com filtro booleano', async () => {
    const r = await t.http().get('/empresas').set('Authorization', TOKEN_SERVICO).expect(200);
    expect(r.body[0]).toMatchObject({ codigo: 'amazonia', filiais: 2, veiculos: 5 });
    await t
      .http()
      .get('/empresas/e1000000-0000-4000-8000-000000000009')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
    await t.http().get('/departamentos').set('Authorization', TOKEN_SERVICO).expect(200);
    await t
      .http()
      .get('/subunidades?tipo=centro_custo&ativo=false')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(repo.subunidades).toHaveBeenCalledWith({ tipo: 'centro_custo', ativo: false });
    await t.http().get('/subunidades?tipo=planeta').set('Authorization', TOKEN_SERVICO).expect(400);
  });

  it('POST /filiais valida, normaliza UF e audita', async () => {
    await t
      .http()
      .post('/filiais')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ nome: '' })
      .expect(400);
    await t
      .http()
      .post('/filiais')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ nome: 'Sinop', cidade: 'Sinop', uf: 'mt', empresa_id: null })
      .expect(201);
    expect(repo.criarFilial).toHaveBeenCalledWith(
      { nome: 'Sinop', cidade: 'Sinop', uf: 'MT', empresaId: null },
      expect.any(Date),
    );
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'filial.criada', atorId: 'sub-ana' }),
    );
  });

  describe('departamentos', () => {
    const frota = tokenPessoa('sub-ana', 'gestao_frota');
    const gestor = tokenPessoa('sub-gil', 'gestor_filial');

    it('GET lista só ativos; incluir_inativos exige veiculos:editar', async () => {
      await t.http().get('/departamentos').set('Authorization', frota).expect(200);
      expect(repo.departamentos).toHaveBeenLastCalledWith({
        incluirInativos: false,
        ids: undefined,
      });
      await t
        .http()
        .get('/departamentos?incluir_inativos=1')
        .set('Authorization', frota)
        .expect(200);
      expect(repo.departamentos).toHaveBeenLastCalledWith({
        incluirInativos: true,
        ids: undefined,
      });
      await t
        .http()
        .get('/departamentos?incluir_inativos=1')
        .set('Authorization', gestor)
        .expect(403);
    });

    it('POST cria com o código gerado e audita; sem permissão dá 403; nome curto dá 400', async () => {
      const r = await t
        .http()
        .post('/departamentos')
        .set('Authorization', frota)
        .send({ nome: '  Locação ' })
        .expect(201);
      expect(r.body).toMatchObject({ codigo: 'locacao', nome: 'Locação' });
      expect(t.auditoria.registrar).toHaveBeenCalledWith(
        expect.objectContaining({ acao: 'departamento.criado', atorId: 'sub-ana' }),
      );
      await t
        .http()
        .post('/departamentos')
        .set('Authorization', gestor)
        .send({ nome: 'Locação' })
        .expect(403);
      await t
        .http()
        .post('/departamentos')
        .set('Authorization', frota)
        .send({ nome: 'A' })
        .expect(400);
    });

    it('POST com nome repetido dá 409 com a mensagem da tela', async () => {
      repo.departamentoPorNome.mockResolvedValueOnce({ id: DEP.id });
      const r = await t
        .http()
        .post('/departamentos')
        .set('Authorization', frota)
        .send({ nome: 'serviços' })
        .expect(409);
      expect(r.body.message).toBe('Já existe um departamento com esse nome.');
    });

    it('PATCH descontinuar em uso pede confirmação e depois grava', async () => {
      const r = await t
        .http()
        .patch(`/departamentos/${DEP.id}`)
        .set('Authorization', frota)
        .send({ ativo: false })
        .expect(409);
      expect(r.body).toMatchObject({ codigo: 'departamento_em_uso', pessoas: 2, veiculos: 3 });
      await t
        .http()
        .patch(`/departamentos/${DEP.id}`)
        .set('Authorization', frota)
        .send({ ativo: false, confirmar: true })
        .expect(200);
      expect(t.auditoria.registrar).toHaveBeenCalledWith(
        expect.objectContaining({ acao: 'departamento.descontinuado' }),
      );
    });

    it('PATCH valida o corpo, a permissão e a existência', async () => {
      await t
        .http()
        .patch(`/departamentos/${DEP.id}`)
        .set('Authorization', frota)
        .send({})
        .expect(400);
      await t
        .http()
        .patch(`/departamentos/${DEP.id}`)
        .set('Authorization', gestor)
        .send({ nome: 'Novo' })
        .expect(403);
      await t
        .http()
        .patch('/departamentos/d1000000-0000-4000-8000-000000000999')
        .set('Authorization', frota)
        .send({ nome: 'Novo' })
        .expect(404);
    });

    it('não existe DELETE', async () => {
      await t.http().delete(`/departamentos/${DEP.id}`).set('Authorization', frota).expect(404);
    });
  });
});
