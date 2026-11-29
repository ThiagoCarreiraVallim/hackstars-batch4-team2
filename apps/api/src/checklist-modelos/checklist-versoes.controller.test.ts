import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { CRIADO_EM, F_PAINEL, F_TRASEIRA, MODELO_ID, modeloFalso } from './__fixtures__/modelo';
import { ChecklistVersoesModule } from './checklist-versoes.module';
import { ChecklistVersoesRepositorio } from './checklist-versoes.repositorio';
import type { PlanoVersao } from './versionamento';

const GESTAO = tokenPessoa('sub-g');
const GESTOR_FILIAL = tokenPessoa('sub-f', 'gestor_filial');
const CONDUTOR = tokenPessoa('sub-c', 'condutor');

describe('ChecklistVersoesController (HTTP)', () => {
  let t: AppModulo;
  let criados: string[] = [];
  const repo = {
    vigente: vi.fn(async () => modeloFalso()),
    porId: vi.fn(async (id: string) =>
      id === MODELO_ID
        ? modeloFalso()
        : criados.includes(id)
          ? modeloFalso({ id, versao: 2, atualizadoPor: 'sub-g', atualizadoPorNome: 'Gestora' })
          : null,
    ),
    versoes: vi.fn(async (codigo: string) =>
      codigo === 'c1-semanal'
        ? [
            {
              id: MODELO_ID,
              versao: 1,
              ativo: true,
              atualizadoEm: CRIADO_EM,
              atualizadoPor: 'seed',
              atualizadoPorNome: null,
              resumo: ['Versão inicial do checklist.'],
            },
          ]
        : [],
    ),
    criarVersao: vi.fn(async (plano: PlanoVersao) => {
      criados = [...criados, plano.modelo.id];
      return 'criada' as const;
    }),
  };

  beforeAll(async () => {
    t = await criarAppModulo(ChecklistVersoesModule, [[ChecklistVersoesRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /checklist-modelos/configuracao: qualquer autenticado, em snake_case', async () => {
    const r = await t
      .http()
      .get('/checklist-modelos/configuracao')
      .set('Authorization', CONDUTOR)
      .expect(200);
    expect(r.body).toMatchObject({ id: MODELO_ID, codigo: 'c1-semanal', versao: 1 });
    expect(r.body.fotos.at(-1)).toMatchObject({ posicao: 'painel_hodometro', travada: true });
    expect(r.body.perguntas[0]).toMatchObject({
      abre_chamado: true,
      categoria_chamado: 'Motor',
      resposta_problema: 'sim',
    });
    await t.http().get('/checklist-modelos/configuracao').expect(401);
  });

  it('versões: só gestão de frota; 404 sem versões; código inválido = 400', async () => {
    const r = await t
      .http()
      .get('/checklist-modelos/c1-semanal/versoes')
      .set('Authorization', GESTAO)
      .expect(200);
    expect(r.body[0]).toMatchObject({ versao: 1, resumo: ['Versão inicial do checklist.'] });
    await t
      .http()
      .get('/checklist-modelos/c1-semanal/versoes')
      .set('Authorization', GESTOR_FILIAL)
      .expect(403);
    await t.http().get('/checklist-modelos/outro/versoes').set('Authorization', GESTAO).expect(404);
    await t.http().get('/checklist-modelos/C%20X/versoes').set('Authorization', GESTAO).expect(400);
  });

  it('POST versões: cria N+1; 409 versão velha; 400 painel; 403 sem veiculos:editar', async () => {
    const url = `/checklist-modelos/${MODELO_ID}/versoes`;
    const r = await t
      .http()
      .post(url)
      .set('Authorization', GESTAO)
      .send({
        versao_base: 1,
        fotos: [{ id: F_TRASEIRA, ativo: false }],
        perguntas: [
          {
            id: null,
            rotulo: 'Luz de alerta acesa?',
            ativo: true,
            abre_chamado: true,
            categoria_chamado: 'Luz de alerta',
          },
        ],
      })
      .expect(201);
    expect(r.body).toMatchObject({ versao: 2, atualizado_por_nome: 'Gestora' });
    expect(repo.criarVersao).toHaveBeenCalledWith(
      expect.objectContaining({ versaoBase: 1 }),
      expect.objectContaining({ atorId: 'sub-g', acao: 'checklist_modelo.versionado' }),
    );

    const velha = await t
      .http()
      .post(url)
      .set('Authorization', GESTAO)
      .send({ versao_base: 0 + 2, fotos: [{ id: F_TRASEIRA, ativo: false }] })
      .expect(409);
    expect(velha.body.message).toBe('O checklist mudou desde que você abriu. Recarregue a página.');

    const painel = await t
      .http()
      .post(url)
      .set('Authorization', GESTAO)
      .send({ versao_base: 1, fotos: [{ id: F_PAINEL, ativo: false }] })
      .expect(400);
    expect(painel.body.mensagens).toEqual([
      'A foto do painel não pode ser desligada: é dela que a IA lê o hodômetro.',
    ]);

    await t.http().post(url).set('Authorization', GESTAO).send({ fotos: [] }).expect(400);
    await t
      .http()
      .post(url)
      .set('Authorization', GESTOR_FILIAL)
      .send({ versao_base: 1, fotos: [{ id: F_TRASEIRA, ativo: false }] })
      .expect(403);
    await t
      .http()
      .post(url)
      .set('Authorization', TOKEN_SERVICO)
      .send({ versao_base: 1, fotos: [{ id: F_TRASEIRA, ativo: false }] })
      .expect(403);
  });
});
