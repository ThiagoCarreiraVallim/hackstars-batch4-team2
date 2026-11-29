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

const DEPTO = {
  id: '7a000000-0000-4000-8000-0000000000d1',
  codigo: 'servicos',
  nome: 'Serviços',
  ativo: true,
  pessoas: 1,
  veiculos: 2,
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
    departamentoPorId: vi.fn(async (id: string) => (id === DEPTO.id ? { ...DEPTO } : null)),
    departamentoPorNome: vi.fn().mockResolvedValue(null),
    codigosDepartamento: vi.fn().mockResolvedValue([]),
    criarDepartamento: vi.fn(async (d: object) => ({ ...DEPTO, ...d })),
    atualizarDepartamento: vi.fn(async (_id: string, d: object) => ({ ...DEPTO, ...d })),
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
    expect(repo.filiais).toHaveBeenCalledWith({ busca: 'sin' }, expect.anything());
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

  it('POST/PATCH /subunidades: só com veiculos:editar', async () => {
    const corpo = { tipo: 'centro_custo', codigo: 'cc_ti', nome: 'TI' };
    await t.http().post('/subunidades').set('Authorization', TOKEN_SERVICO).send(corpo).expect(403);
    await t
      .http()
      .patch('/subunidades/e1000000-0000-4000-8000-000000000009')
      .set('Authorization', tokenPessoa('sub-c', 'gestor_filial'))
      .send({ nome: 'TI' })
      .expect(403);
    expect(repo.criarSubunidade).not.toHaveBeenCalled();
    expect(repo.atualizarSubunidade).not.toHaveBeenCalled();
  });

  it('PATCH /filiais/:id: só gestão de frota, valida e audita como filial.corrigida', async () => {
    const url = `/filiais/${FILIAL_SINOP}`;
    const corpo = { cidade: 'Sinop', nome: 'Sinop Centro' };
    await t.http().patch(url).set('Authorization', TOKEN_SERVICO).send(corpo).expect(403);
    await t
      .http()
      .patch(url)
      .set('Authorization', tokenPessoa('sub-carla', 'gestor_filial'))
      .send(corpo)
      .expect(403);
    await t
      .http()
      .patch(url)
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ nome: '' })
      .expect(400);
    repo.atualizarFilial.mockResolvedValueOnce({ ...SINOP, nome: 'Sinop Centro' });
    const r = await t
      .http()
      .patch(url)
      .set('Authorization', tokenPessoa('sub-ana'))
      .send(corpo)
      .expect(200);
    expect(r.body.nome).toBe('Sinop Centro');
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'filial.corrigida',
        atorId: 'sub-ana',
        entidadeId: SINOP.id,
      }),
    );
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

  it('departamentos: incluir_inativos, POST e PATCH com veiculos:editar (C4)', async () => {
    await t
      .http()
      .get('/departamentos?incluir_inativos=1')
      .set('Authorization', tokenPessoa('sub-g', 'gestor_filial'))
      .expect(403);
    await t
      .http()
      .get('/departamentos?incluir_inativos=1')
      .set('Authorization', tokenPessoa('sub-ana'))
      .expect(200);
    expect(repo.departamentos).toHaveBeenLastCalledWith({ incluirInativos: true, ids: undefined });

    await t
      .http()
      .post('/departamentos')
      .set('Authorization', tokenPessoa('sub-g', 'gestor_filial'))
      .send({ nome: 'Locação' })
      .expect(403);
    await t
      .http()
      .post('/departamentos')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ nome: ' x ' })
      .expect(400);
    const criado = await t
      .http()
      .post('/departamentos')
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ nome: '  Locação  ' })
      .expect(201);
    expect(criado.body).toMatchObject({ codigo: 'locacao', nome: 'Locação' });

    const emUso = await t
      .http()
      .patch(`/departamentos/${DEPTO.id}`)
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ ativo: false })
      .expect(409);
    expect(emUso.body).toMatchObject({ codigo: 'departamento_em_uso', pessoas: 1, veiculos: 2 });
    await t
      .http()
      .patch(`/departamentos/${DEPTO.id}`)
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ ativo: false, confirmar: true })
      .expect(200);
    await t
      .http()
      .patch(`/departamentos/${DEPTO.id}`)
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({})
      .expect(400);
  });
});
