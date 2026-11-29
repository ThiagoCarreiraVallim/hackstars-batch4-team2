import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { CondutoresModule } from './condutores.module';
import { CondutoresRepositorio } from './condutores.repositorio';

const LINHA = {
  id: 'c0000000-0000-4000-8000-000000000006',
  nome: 'Pessoa Simulada',
  cpf: '52998224725',
  cnh: '04512345678',
  cnhValidade: new Date('2020-01-01T00:00:00Z'),
  filialId: '7a000000-0000-4000-8000-000000000001',
  filial: 'Sinop',
  departamentoId: null,
  telefone: null,
  email: null,
  papel: 'condutor',
  ativo: true,
  cadastroBloqueado: false,
  motivoBloqueio: null,
  exigirDocumentacao: false,
  veiculos: [{ id: 'c1000000-0000-4000-8000-000000000005', placa: 'RQP3E45' }],
  simulado: true,
};

describe('CondutoresController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    listar: vi.fn(async () => [structuredClone(LINHA)]),
    porId: vi.fn(async (id: string) => (id === LINHA.id ? structuredClone(LINHA) : null)),
  };

  beforeAll(async () => {
    t = await criarAppModulo(CondutoresModule, [[CondutoresRepositorio, repo]]);
    // gestor de filial de Sinop (C4: sem filial ele não vê ninguém)
    await t.usuarios.salvarDoLogto({
      logtoId: 'sub-a',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: LINHA.filialId,
    });
  });
  afterAll(() => t.fechar());

  it('lista mascarada em snake_case, com alerta de CNH vencida', async () => {
    const r = await t
      .http()
      .get('/condutores?cnh=alerta&ativo=true')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({
      cpf: '***.982.247-**',
      cnh: '*******5678',
      cnh_validade: '2020-01-01',
      alerta_cnh: { situacao: 'vencido' },
      veiculos: [{ placa: 'RQP3E45' }],
    });
    expect(repo.listar).toHaveBeenCalledWith(
      expect.objectContaining({ cnh: 'alerta', ativo: true, diasAlerta: 30 }),
      expect.any(Date),
      expect.objectContaining({ vazio: false }),
    );
    await t.http().get('/condutores?cnh=talvez').set('Authorization', TOKEN_SERVICO).expect(400);
  });

  it('revelar=true só tira a máscara com o escopo dados_pessoais:ler', async () => {
    const semEscopo = await t
      .http()
      .get(`/condutores/${LINHA.id}?revelar=true`)
      .set('Authorization', tokenPessoa('sub-a', 'gestor_filial'))
      .expect(200);
    expect(semEscopo.body.cpf).toBe('***.982.247-**');
    const comEscopo = await t
      .http()
      .get(`/condutores/${LINHA.id}?revelar=true`)
      .set('Authorization', tokenPessoa('sub-b', 'gestao_frota'))
      .expect(200);
    expect(comEscopo.body.cpf).toBe('52998224725');
    await t
      .http()
      .get('/condutores/c0000000-0000-4000-8000-000000000999')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
  });

  it('escopo C4: gestor de outra filial não vê a pessoa (404) e a lista vem vazia', async () => {
    await t.usuarios.salvarDoLogto({
      logtoId: 'sub-sorriso',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: '7a000000-0000-4000-8000-000000000002',
    });
    const token = tokenPessoa('sub-sorriso', 'gestor_filial');
    await t.http().get(`/condutores/${LINHA.id}`).set('Authorization', token).expect(404);
    repo.listar.mockClear();
    await t
      .http()
      .get('/condutores?filial_id=7a000000-0000-4000-8000-000000000001')
      .set('Authorization', token)
      .expect(200, []);
    expect(repo.listar).not.toHaveBeenCalled();
  });
});
