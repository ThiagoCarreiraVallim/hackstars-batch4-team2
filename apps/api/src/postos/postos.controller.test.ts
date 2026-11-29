import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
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
  distanciaKm: null,
  selo: null,
  precos: [
    {
      produto: 'gasolina',
      preco: 6.39,
      atualizadoEm: new Date('2026-11-28T10:00:00Z'),
      origem: 'rpa',
    },
  ],
  abastecimentos: 3,
  origemDado: 'simulado',
  simulado: true,
};

describe('PostosController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    listar: vi.fn().mockResolvedValue([POSTO]),
    porId: vi.fn().mockImplementation(async (id: string) => (id === POSTO.id ? POSTO : null)),
    precosVigentes: vi.fn().mockResolvedValue([
      {
        postoId: POSTO.id,
        posto: POSTO.nome,
        cidade: 'Sinop',
        uf: 'MT',
        produto: 'diesel_s10',
        preco: 6.09,
        atualizadoEm: new Date('2026-11-28T10:00:00Z'),
        coletadoEm: new Date('2026-11-28T00:00:00Z'),
        origem: 'manual',
      },
    ]),
    corrigir: vi.fn(),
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

  it('GET /postos/precos-rede: exige abastecimentos:ler, valida o produto e responde em snake_case', async () => {
    await t.http().get('/postos/precos-rede').set('Authorization', TOKEN_SERVICO).expect(403);
    // #127: postos ficam fora da diretoria
    for (const papel of ['prestador', 'diretoria']) {
      await t
        .http()
        .get('/postos/precos-rede')
        .set('Authorization', tokenPessoa('sub-p', papel))
        .expect(403);
    }
    await t
      .http()
      .get('/postos/precos-rede?produto=arla')
      .set('Authorization', tokenPessoa('sub-g', 'gestor_filial'))
      .expect(400);
    const r = await t
      .http()
      .get('/postos/precos-rede?produto=diesel_s10&cidade=sinop')
      .set('Authorization', tokenPessoa('sub-g', 'gestor_filial'))
      .expect(200);
    expect(repo.precosVigentes).toHaveBeenCalledWith({ produto: 'diesel_s10', cidade: 'sinop' });
    expect(r.body).toEqual([
      expect.objectContaining({
        cidade: 'Sinop',
        produto: 'diesel_s10',
        menor_preco: 6.09,
        media_preco: 6.09,
        mais_barato: { id: POSTO.id, nome: 'Posto Trevo', preco: 6.09, origem: 'manual' },
        manuais: 1,
        coletado_em: '2026-11-28',
      }),
    ]);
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

  it('PATCH /postos/:id: só gestão de frota, preço validado e diesel_s10 no JSON', async () => {
    const url = `/postos/${POSTO.id}`;
    const corpo = { distancia_km: 2.5, selo: 'melhor_escolha', precos: { diesel_s10: 6.09 } };
    await t.http().patch(url).set('Authorization', TOKEN_SERVICO).send(corpo).expect(403);
    await t
      .http()
      .patch(url)
      .set('Authorization', tokenPessoa('sub-carla', 'gestor_filial'))
      .send(corpo)
      .expect(403);
    const invalido = await t
      .http()
      .patch(url)
      .set('Authorization', tokenPessoa('sub-ana'))
      .send({ precos: { diesel: 25 } })
      .expect(400);
    expect(invalido.body.erros[0].campo).toBe('precos.diesel');

    const manual = {
      produto: 'diesel_s10',
      preco: 6.09,
      atualizadoEm: new Date(),
      origem: 'manual',
    };
    repo.corrigir.mockResolvedValueOnce({
      ...POSTO,
      distanciaKm: 2.5,
      selo: 'melhor_escolha',
      precos: [...POSTO.precos, manual],
    });
    const r = await t
      .http()
      .patch(url)
      .set('Authorization', tokenPessoa('sub-ana'))
      .send(corpo)
      .expect(200);
    expect(r.body).toMatchObject({ distancia_km: 2.5, selo: 'melhor_escolha' });
    expect(r.body.precos[1]).toMatchObject({ produto: 'diesel_s10', origem: 'manual' });
    expect(repo.corrigir).toHaveBeenCalledWith(
      POSTO.id,
      { distanciaKm: 2.5, selo: 'melhor_escolha' },
      [{ produto: 'diesel_s10', preco: 6.09 }],
      expect.any(Date),
    );
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'posto.corrigido', atorId: 'sub-ana' }),
    );
  });
});
