import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { PostosModule } from './postos.module';
import { PostosRepositorio } from './postos.repositorio';

const POSTO = {
  id: 'c9b00000-0000-4000-8000-000000000001',
  cnpj: '99800000000100',
  nome: 'Posto Trevo',
  razaoSocial: null,
  endereco: null,
  bairro: null,
  cidade: 'Sinop',
  uf: 'MT',
  telefone: null,
  latitude: null,
  longitude: null,
  horarioFuncionamento: '24 horas',
  situacaoRede: 'ATIVO',
  precos: [{ produto: 'gasolina', preco: 6.39, atualizadoEm: new Date('2026-11-28T10:00:00Z') }],
  abastecimentos: 3,
  origemDado: 'simulado',
  simulado: true,
};

describe('PostosController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    listar: vi.fn().mockResolvedValue([POSTO]),
    porId: vi.fn().mockImplementation(async (id: string) => (id === POSTO.id ? POSTO : null)),
  };

  beforeAll(async () => {
    t = await criarAppModulo(PostosModule, [[PostosRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /postos com filtros e resposta em snake_case', async () => {
    const r = await t
      .http()
      .get('/postos?produto=diesel_s10&cidade=sinop')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body[0]).toMatchObject({ situacao_rede: 'ATIVO', origem_dado: 'simulado' });
    expect(r.body[0].precos[0]).toMatchObject({ produto: 'gasolina', preco: 6.39 });
    expect(repo.listar).toHaveBeenCalledWith(
      expect.objectContaining({ produto: 'diesel_s10', cidade: 'sinop', limite: 500 }),
    );
  });

  it('produto inválido = 400; detalhe e 404', async () => {
    await t.http().get('/postos?produto=arla').set('Authorization', TOKEN_SERVICO).expect(400);
    await t.http().get(`/postos/${POSTO.id}`).set('Authorization', TOKEN_SERVICO).expect(200);
    await t
      .http()
      .get('/postos/00000000-0000-4000-8000-000000000999')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
  });
});
