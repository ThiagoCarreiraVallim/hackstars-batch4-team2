import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { AntesDepoisModule } from './antes-depois.module';
import { AntesDepoisRepositorio } from './antes-depois.repositorio';

const FILIAL = 'f1000000-0000-4000-8000-000000000001';
const DEPARTAMENTO = 'd1000000-0000-4000-8000-000000000001';

describe('AntesDepoisController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    veiculos: vi.fn().mockResolvedValue([
      { id: 'v1', simulado: true },
      { id: 'v2', simulado: true },
    ]),
    checklists: vi.fn().mockResolvedValue([]),
    chamados: vi.fn().mockResolvedValue([
      {
        status: 'aberto',
        responsavel: 'Oficina interna',
        abertoEm: new Date(),
        prazoEm: new Date(Date.now() + 86_400_000),
        slaHoras: 24,
        resolvidoEm: null,
        simulado: true,
      },
    ]),
  };

  beforeAll(async () => {
    t = await criarAppModulo(AntesDepoisModule, [[AntesDepoisRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /antes-depois/indicadores em snake_case, com o filtro na área', async () => {
    const r = await t
      .http()
      .get(`/antes-depois/indicadores?filial_id=${FILIAL}&departamento=${DEPARTAMENTO}`)
      .set('Authorization', tokenPessoa('sub-d', 'diretoria'))
      .expect(200);
    expect(r.body).toMatchObject({
      checklists_em_dia: { em_dia: expect.any(Number), total: 2 },
      chamados_com_responsavel: { com_responsavel: 1, total: 1, pct: 100 },
      chamados_no_prazo: { no_prazo: 1, total: 1, pct: 100 },
      periodo_chamados: { de: expect.any(String), ate: expect.any(String) },
      simulado: true,
    });
    expect(repo.veiculos).toHaveBeenCalledWith(
      expect.objectContaining({ filialIds: [FILIAL], departamentoIds: [DEPARTAMENTO] }),
    );
  });

  it('exige painel:ler e valida os filtros', async () => {
    await t
      .http()
      .get('/antes-depois/indicadores')
      .set('Authorization', tokenPessoa('sub-c', 'condutor'))
      .expect(403);
    await t.http().get('/antes-depois/indicadores').set('Authorization', TOKEN_SERVICO).expect(403);
    // #127: antes x depois é do gestor de frota e da diretoria
    const gestor = await t
      .http()
      .get('/antes-depois/indicadores')
      .set('Authorization', tokenPessoa('sub-g', 'gestor_filial'))
      .expect(403);
    expect(gestor.body.message).toContain('antes x depois');
    await t
      .http()
      .get('/antes-depois/indicadores?filial_id=x')
      .set('Authorization', tokenPessoa())
      .expect(400);
  });
});
