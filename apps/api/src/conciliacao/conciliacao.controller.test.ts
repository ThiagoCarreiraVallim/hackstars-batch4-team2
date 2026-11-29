import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { ConciliacaoModule } from './conciliacao.module';
import { ConciliacaoRepositorio } from './conciliacao.repositorio';

const V1 = 'c1000000-0000-4000-8000-000000000001';

describe('ConciliacaoController (HTTP)', () => {
  let t: AppModulo;
  const repo = {
    veiculos: vi.fn().mockResolvedValue([
      {
        id: V1,
        placa: 'QBA1D23',
        empresaId: null,
        filialId: null,
        filial: 'Sinop',
        departamentoId: null,
        departamento: null,
      },
    ]),
    dados: vi.fn().mockResolvedValue({
      abastecido: [{ veiculoId: V1, minimo: 100, maximo: 1_100, leituras: 3 }],
      informado: [],
      rastreado: [{ veiculoId: V1, km: 800, fontes: ['mobi7'], importadoEm: null }],
      faturado: [],
      aprovacoes: [],
    }),
    aprovar: vi.fn(async (a) => a),
  };

  beforeAll(async () => {
    t = await criarAppModulo(ConciliacaoModule, [[ConciliacaoRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /conciliacao em snake_case com painel:ler; condutor 403; mês inválido 400', async () => {
    const r = await t
      .http()
      .get('/conciliacao?mes=2026-10&tolerancia_pct=20')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .expect(200);
    expect(r.body).toMatchObject({ mes: '2026-10', tolerancia_pct: 20 });
    expect(r.body.linhas[0]).toMatchObject({
      placa: 'QBA1D23',
      km_abastecido: 1_000,
      km_rastreado: 800,
      status: 'divergente',
      maior_desvio_pct: 25,
    });
    await t
      .http()
      .get('/conciliacao')
      .set('Authorization', tokenPessoa('sub-c', 'condutor'))
      .expect(403);
    await t
      .http()
      .get('/conciliacao?mes=2026-13')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .expect(400);
  });

  it('POST /conciliacao/aprovacoes exige fechamento:gerar e grava a auditoria', async () => {
    const corpo = { veiculo_id: V1, mes: '2026-10', justificativa: 'Rastreador em manutenção' };
    await t
      .http()
      .post('/conciliacao/aprovacoes')
      .set('Authorization', tokenPessoa('sub-gf', 'gestor_filial'))
      .send(corpo)
      .expect(403);
    await t
      .http()
      .post('/conciliacao/aprovacoes')
      .set('Authorization', TOKEN_SERVICO)
      .send(corpo)
      .expect(403);
    const r = await t
      .http()
      .post('/conciliacao/aprovacoes')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .send(corpo)
      .expect(200);
    expect(r.body).toMatchObject({
      veiculo_id: V1,
      aprovado_por: 'sub-frota',
      km_abastecido: 1_000,
    });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'conciliacao.aprovada', atorId: 'sub-frota' }),
    );
    await t
      .http()
      .post('/conciliacao/aprovacoes')
      .set('Authorization', tokenPessoa('sub-frota', 'gestao_frota'))
      .send({ ...corpo, justificativa: 'x' })
      .expect(400);
  });
});
