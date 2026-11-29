import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import { UsuariosRepositorio } from '../auth/usuarios.repositorio';
import { AbastecimentosRepositorio } from '../abastecimentos/abastecimentos.repositorio';
import { PainelModule } from './painel.module';
import { PainelRepositorio } from './painel.repositorio';

describe('PainelController (HTTP)', () => {
  let t: AppModulo;
  const vazio = vi.fn().mockResolvedValue([]);
  const repo = {
    empresas: vazio,
    filiais: vazio,
    veiculos: vi.fn().mockResolvedValue([]),
    chamados: vazio,
    condutores: vazio,
    liberacoesAtivas: vazio,
    multasComPrazo: vazio,
    orcamento: vazio,
  };
  const abast = { listar: vazio, paraConsumo: vazio, regrasAtivas: vazio };

  const FILIAL = '7a000000-0000-4000-8000-000000000001';
  const SETOR = '7a000000-0000-4000-8000-0000000000d1';
  beforeAll(async () => {
    const usuarios = new UsuariosRepositorioFalso();
    const gil = await usuarios.salvarDoLogto({
      logtoId: 'sub-gil',
      papel: 'gestor_filial',
      papeisLogto: ['gestor_filial'],
      filialId: FILIAL,
    });
    usuarios.departamentos.set(gil.id, [SETOR]);
    t = await criarAppModulo(PainelModule, [
      [PainelRepositorio, repo],
      [AbastecimentosRepositorio, abast],
      [UsuariosRepositorio, usuarios],
    ]);
  });
  afterAll(() => t.fechar());

  it('três visões em snake_case; visão inválida = 400', async () => {
    const op = await t.http().get('/painel').set('Authorization', TOKEN_SERVICO).expect(200);
    expect(op.body).toMatchObject({
      visao: 'operacional',
      total_veiculos: 0,
      checklists_atrasados: [],
    });
    const est = await t
      .http()
      .get('/painel?visao=estrategica&mes=2026-11')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(est.body).toMatchObject({ mes: 'novembro/2026', desvios: [] });
    const dir = await t
      .http()
      .get('/painel?visao=diretoria')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(dir.body.nota_frota).toMatchObject({ nota: null, faixa: 'sem_dados' });
    await t.http().get('/painel?visao=gerente').set('Authorization', TOKEN_SERVICO).expect(400);
  });

  it('GET /painel/nota-frota com pesos', async () => {
    const r = await t
      .http()
      .get('/painel/nota-frota?peso_checklists=50')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body.pesos).toEqual({
      checklists_em_dia: 50,
      chamados_no_prazo: 25,
      cadastros_completos: 25,
      tempo_resposta: 25,
    });
    await t
      .http()
      .get('/painel/nota-frota?peso_tempo=-1')
      .set('Authorization', TOKEN_SERVICO)
      .expect(400);
  });

  it('escopo: o gestor de filial consulta só a filial e o setor dele; frota e serviço, tudo', async () => {
    repo.veiculos.mockClear();
    await t
      .http()
      .get('/painel')
      .set('Authorization', tokenPessoa('sub-gil', 'gestor_filial'))
      .expect(200);
    expect(repo.veiculos).toHaveBeenLastCalledWith(
      expect.objectContaining({
        restricao: {
          filialIds: [FILIAL],
          departamentoIds: [SETOR],
          incluirSemDepartamento: true,
          vazio: false,
        },
      }),
    );
    // filial pedida fora do escopo: restrição vazia, sem 403
    await t
      .http()
      .get('/painel/nota-frota?filial_id=7a000000-0000-4000-8000-000000000002')
      .set('Authorization', tokenPessoa('sub-gil', 'gestor_filial'))
      .expect(200);
    expect(repo.veiculos).toHaveBeenLastCalledWith(
      expect.objectContaining({ restricao: expect.objectContaining({ vazio: true }) }),
    );
    for (const auth of [tokenPessoa('sub-f', 'gestao_frota'), TOKEN_SERVICO]) {
      await t.http().get('/painel').set('Authorization', auth).expect(200);
      expect(repo.veiculos).toHaveBeenLastCalledWith(
        expect.objectContaining({ restricao: { vazio: false } }),
      );
    }
  });
});
