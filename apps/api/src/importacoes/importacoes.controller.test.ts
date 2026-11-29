import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { PessoasRepositorio } from './pessoas.repositorio';
import { UnidadesRepositorio } from './unidades.repositorio';
import { ImportacoesModule } from './importacoes.module';
import { ImportacoesRepositorio } from './importacoes.repositorio';
import { RELACAO, planilha } from './importacoes.service.test';

const GESTAO = tokenPessoa('sub-g', 'gestao_frota');

describe('ImportacoesController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    listar: vi.fn().mockResolvedValue([]),
    porId: vi.fn().mockResolvedValue(null),
    jaImportado: vi.fn().mockResolvedValue(null),
    registrar: vi.fn(async (d) => ({ id: 'i1', ...d })),
    filialExiste: vi.fn().mockResolvedValue(true),
    temDadosPrime: vi.fn().mockResolvedValue(false),
    aplicarRelacaoVeiculos: vi.fn().mockResolvedValue({ criados: 2, atualizados: 0, avisos: [] }),
    aplicarOrcamento: vi.fn(),
  };

  beforeAll(async () => {
    t = await criarAppModulo(ImportacoesModule, [
      [ImportacoesRepositorio, repo],
      [PessoasRepositorio, { codigoEmpresa: vi.fn(), aplicarBasePessoas: vi.fn() }],
      [UnidadesRepositorio, { aplicarUnidades: vi.fn() }],
    ]);
  });
  afterAll(() => t.fechar());

  it('POST multipart: prévia e aplicação, em snake_case', async () => {
    const xlsx = await planilha(RELACAO);
    const previa = await t
      .http()
      .post('/importacoes')
      .set('Authorization', GESTAO)
      .field('fonte', 'planilha_frota')
      .attach('arquivo', xlsx, 'relacao.xlsx')
      .expect(201);
    expect(previa.body).toMatchObject({
      aplicada: false,
      importacao: { linhas_validas: 2, enviado_por: 'sub-g' },
      previa: [
        { placa: 'TST1A11', cidade: 'Sinop', departamento: 'servicos' },
        { uso: 'coletivo' },
      ],
    });
    const aplicada = await t
      .http()
      .post('/importacoes')
      .set('Authorization', GESTAO)
      .field('fonte', 'planilha_frota')
      .field('aplicar', 'true')
      .attach('arquivo', xlsx, 'relacao.xlsx')
      .expect(201);
    expect(aplicada.body.aplicacao).toEqual({ criados: 2, atualizados: 0, avisos: [] });
  });

  it('sem veiculos:editar nem integracoes:gerir: 403 (inclusive o token de serviço)', async () => {
    for (const token of [
      tokenPessoa('sub-c', 'condutor'),
      tokenPessoa('sub-d', 'diretoria'),
      TOKEN_SERVICO,
    ]) {
      await t
        .http()
        .post('/importacoes')
        .set('Authorization', token)
        .field('fonte', 'planilha_frota')
        .attach('arquivo', await planilha(RELACAO), 'relacao.xlsx')
        .expect(403);
    }
    await t
      .http()
      .get('/importacoes')
      .set('Authorization', tokenPessoa('sub-c', 'condutor'))
      .expect(403);
    // papel legado do #127 (admin_ti) não importa mais: integrações ficam com o gestor de frota
    await t
      .http()
      .post('/importacoes')
      .set('Authorization', tokenPessoa('sub-ti', 'admin_ti'))
      .field('fonte', 'planilha_frota')
      .attach('arquivo', await planilha(RELACAO), 'relacao.xlsx')
      .expect(403);
  });

  it('base de pessoas sem a chave no servidor: 503 com a mensagem', async () => {
    const r = await t
      .http()
      .post('/importacoes')
      .set('Authorization', GESTAO)
      .field('fonte', 'planilha_pessoas')
      .field('empresa_id', '7e000000-0000-4000-8000-000000000001')
      .attach('arquivo', Buffer.from('qualquer'), 'pessoas.xlsx')
      .expect(503);
    expect(r.body.message).toContain('chave de pseudonimização');
  });

  it('baixa o modelo sintético da fonte', async () => {
    const r = await t
      .http()
      .get('/importacoes/modelos/planilha_unidades')
      .set('Authorization', GESTAO)
      .expect(200);
    expect(r.headers['content-disposition']).toContain('attachment');
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.text).toContain('unidade;cidade;uf');
    await t.http().get('/importacoes/modelos/outra').set('Authorization', GESTAO).expect(400);
  });

  it('banco com dado do Prime: planilha de frota vira 409 com a mensagem', async () => {
    repo.temDadosPrime.mockResolvedValueOnce(true);
    const r = await t
      .http()
      .post('/importacoes')
      .set('Authorization', GESTAO)
      .field('fonte', 'planilha_frota')
      .attach('arquivo', await planilha(RELACAO), 'relacao.xlsx')
      .expect(409);
    expect(JSON.stringify(r.body)).toContain('importar:prime');
  });

  it('valida a fonte, exige arquivo e 404 do detalhe', async () => {
    await t
      .http()
      .post('/importacoes')
      .set('Authorization', GESTAO)
      .field('fonte', 'outra')
      .expect(400);
    await t
      .http()
      .post('/importacoes')
      .set('Authorization', GESTAO)
      .field('fonte', 'planilha_frota')
      .expect(400);
    await t
      .http()
      .get('/importacoes?fonte=planilha_frota')
      .set('Authorization', GESTAO)
      .expect(200);
    await t
      .http()
      .get('/importacoes/00000000-0000-4000-8000-000000000001')
      .set('Authorization', GESTAO)
      .expect(404);
  });
});
