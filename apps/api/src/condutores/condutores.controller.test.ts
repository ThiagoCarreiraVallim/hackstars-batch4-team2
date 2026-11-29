import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import { UsuariosRepositorio } from '../auth/usuarios.repositorio';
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
  // repositório que respeita a restrição de filial, como o Drizzle
  const naFilial = (r?: { vazio: boolean; filialIds?: string[] }) =>
    !r || (!r.vazio && (!r.filialIds || r.filialIds.includes(LINHA.filialId)));
  const repo = {
    listar: vi.fn(async (_f: unknown, _hoje: Date, r?: { vazio: boolean; filialIds?: string[] }) =>
      naFilial(r) ? [structuredClone(LINHA)] : [],
    ),
    porId: vi.fn(async (id: string, r?: { vazio: boolean; filialIds?: string[] }) =>
      id === LINHA.id && naFilial(r) ? structuredClone(LINHA) : null,
    ),
  };

  beforeAll(async () => {
    const usuarios = new UsuariosRepositorioFalso();
    const gil = await usuarios.salvarDoLogto({
      logtoId: 'sub-gil',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: LINHA.filialId,
    });
    usuarios.departamentos.set(gil.id, ['7a000000-0000-4000-8000-0000000000d1']);
    const outro = await usuarios.salvarDoLogto({
      logtoId: 'sub-outra-filial',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: '7a000000-0000-4000-8000-000000000002',
    });
    usuarios.departamentos.set(outro.id, []);
    t = await criarAppModulo(CondutoresModule, [
      [CondutoresRepositorio, repo],
      [UsuariosRepositorio, usuarios],
    ]);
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
      { vazio: false },
    );
    await t.http().get('/condutores?cnh=talvez').set('Authorization', TOKEN_SERVICO).expect(400);
  });

  it('revelar=true só tira a máscara com o escopo dados_pessoais:ler', async () => {
    const semEscopo = await t
      .http()
      .get(`/condutores/${LINHA.id}?revelar=true`)
      .set('Authorization', tokenPessoa('sub-gil', 'gestor_filial'))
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

  it('escopo: gestor da filial vê a pessoa; gestor de outra filial recebe lista vazia e 404', async () => {
    const dele = tokenPessoa('sub-gil', 'gestor_filial');
    const deOutra = tokenPessoa('sub-outra-filial', 'gestor_filial');
    expect(
      (await t.http().get('/condutores').set('Authorization', dele).expect(200)).body,
    ).toHaveLength(1);
    await t.http().get(`/condutores/${LINHA.id}`).set('Authorization', dele).expect(200);
    expect(
      (await t.http().get('/condutores').set('Authorization', deOutra).expect(200)).body,
    ).toEqual([]);
    await t.http().get(`/condutores/${LINHA.id}`).set('Authorization', deOutra).expect(404);
    // gestão de frota e serviço veem tudo
    await t.http().get('/condutores').set('Authorization', TOKEN_SERVICO).expect(200);
    await t
      .http()
      .get(`/condutores/${LINHA.id}`)
      .set('Authorization', tokenPessoa('sub-f', 'gestao_frota'))
      .expect(200);
  });
});
