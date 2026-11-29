import { describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AbastecimentosService } from '../abastecimentos/abastecimentos.service';
import type { PainelRepositorio } from './painel.repositorio';
import { filtrosNotaSchema, filtrosPainelSchema, type VeiculoPainel } from './painel.schema';
import { PainelService, resolverEscopo, totalConsumo, veiculoCompleto } from './painel.service';

const AGORA = new Date('2026-11-28T15:00:00Z');
const F1 = '7a000000-0000-4000-8000-000000000001';
const F2 = '7a000000-0000-4000-8000-000000000002';
const E1 = 'e1000000-0000-4000-8000-000000000001';

const veiculo = (id: string, extra: Partial<VeiculoPainel> = {}): VeiculoPainel => ({
  id,
  placa: `TST${id.slice(-4)}`,
  empresaId: E1,
  filialId: F1,
  departamentoId: 'd1',
  condutorId: 'c1',
  uso: 'individual',
  situacao: 'ativo',
  combustivel: 'diesel',
  cartaoFinal: '1234',
  cartaoStatus: 'liberado',
  cartaoMotivo: null,
  cartaoAtualizadoEm: null,
  ultimoChecklistEm: new Date('2026-11-25T12:00:00Z'),
  ...extra,
});

function criar() {
  const repo = {
    empresas: vi.fn().mockResolvedValue([{ id: E1, nome: 'Amazônia Máquinas' }]),
    filiais: vi.fn().mockResolvedValue([
      { id: F1, nome: 'Sinop', cidade: 'Sinop', empresaId: E1 },
      { id: F2, nome: 'Sorriso', cidade: 'Sorriso', empresaId: E1 },
    ]),
    veiculos: vi.fn().mockResolvedValue([
      veiculo('v0001'),
      veiculo('v0002', {
        ultimoChecklistEm: null,
        cartaoStatus: 'bloqueado',
        cartaoMotivo: '[checklist] vencido',
      }),
      veiculo('v0003', { filialId: F2, departamentoId: null, situacao: 'manutencao' }),
    ]),
    chamados: vi.fn().mockResolvedValue([
      {
        id: 'ch1',
        veiculoId: 'v0001',
        placa: 'TSTv0001',
        filialId: F1,
        categoria: 'mecanica',
        prioridade: 'alta',
        status: 'aberto',
        slaHoras: 24,
        abertoEm: new Date('2026-11-28T10:00:00Z'),
        resolvidoEm: null,
      },
      {
        id: 'ch2',
        veiculoId: 'v0003',
        placa: 'TSTv0003',
        filialId: F2,
        categoria: 'pneu',
        prioridade: 'media',
        status: 'aberto',
        slaHoras: 24,
        abertoEm: new Date('2026-11-20T10:00:00Z'),
        resolvidoEm: null,
      },
      {
        id: 'ch3',
        veiculoId: 'v0001',
        placa: 'TSTv0001',
        filialId: F1,
        categoria: 'pneu',
        prioridade: 'baixa',
        status: 'resolvido',
        slaHoras: 48,
        abertoEm: new Date('2026-11-10T10:00:00Z'),
        resolvidoEm: new Date('2026-11-11T10:00:00Z'),
      },
    ]),
    condutores: vi.fn().mockResolvedValue([
      {
        id: 'c1',
        filialId: F1,
        nome: 'Pessoa Simulada',
        telefone: '5566999990001',
        cnhValidade: new Date('2026-12-05T00:00:00Z'),
      },
    ]),
    liberacoesAtivas: vi.fn().mockResolvedValue([
      {
        veiculoId: 'v0002',
        placa: 'TSTv0002',
        litrosMax: 40,
        validaAte: new Date('2026-11-28T22:00:00Z'),
      },
    ]),
    multasComPrazo: vi.fn().mockResolvedValue([
      {
        id: 'm1',
        veiculoId: 'v0001',
        placa: 'TSTv0001',
        ait: '4471-22',
        valor: 195.23,
        prazoIndicacao: new Date('2026-11-30T00:00:00Z'),
        prazoRecurso: null,
      },
    ]),
    orcamento: vi.fn().mockResolvedValue([
      {
        filialId: F1,
        area: 'Serviços',
        categoria: 'combustivel_diesel',
        origem: 'cartao_prime',
        competencia: new Date('2026-10-01'),
        previsto: 1000,
        realizado: 1200,
      },
      {
        filialId: F1,
        area: 'Serviços',
        categoria: 'combustivel_diesel',
        origem: 'cartao_prime',
        competencia: new Date('2026-11-01'),
        previsto: 1000,
        realizado: null,
      },
    ]),
  };
  const abastecimentos = {
    listar: vi.fn().mockResolvedValue([
      {
        id: 'a1',
        veiculoId: 'v0002',
        placa: 'TSTv0002',
        ocorridoEm: new Date('2026-11-27T12:00:00Z'),
        mensagemPrime: 'LITROS ACIMA DO TANQUE',
        motivoRecusa: null,
        codigoBloqueio: 'capacidade_tanque',
      },
      {
        id: 'a2',
        veiculoId: 'fora-do-escopo',
        placa: 'XXX0000',
        ocorridoEm: AGORA,
        mensagemPrime: null,
        motivoRecusa: null,
        codigoBloqueio: null,
      },
    ]),
    consumo: vi.fn().mockResolvedValue([
      {
        veiculoId: 'v0001',
        litros: 100,
        valor: 600,
        kmRodado: 800,
        kmPorLitro: 10,
        custoPorKm: 0.5,
        foraDaFaixa: false,
      },
      {
        veiculoId: 'v0003',
        litros: 50,
        valor: 300,
        kmRodado: 200,
        kmPorLitro: 4,
        custoPorKm: 1,
        foraDaFaixa: true,
      },
    ]),
  };
  const servico = new PainelService(
    repo as unknown as PainelRepositorio,
    abastecimentos as unknown as AbastecimentosService,
  );
  return { repo, abastecimentos, servico };
}

describe('resolverEscopo', () => {
  it('mês atual em MT por padrão; mês e período explícitos', () => {
    const atual = resolverEscopo(filtrosPainelSchema.parse({}), AGORA);
    expect(atual).toMatchObject({
      inicio: new Date('2026-11-01T04:00:00Z'),
      fim: new Date('2026-12-01T04:00:00Z'),
      rotulo: 'novembro/2026',
    });
    expect(resolverEscopo(filtrosPainelSchema.parse({ mes: '2026-03' }), AGORA).rotulo).toBe(
      'março/2026',
    );
    const periodo = resolverEscopo(
      filtrosPainelSchema.parse({ desde: '2026-11-10', ate: '2026-11-20' }),
      AGORA,
    );
    expect(periodo).toMatchObject({
      inicio: new Date('2026-11-10T04:00:00Z'),
      fim: new Date('2026-11-21T04:00:00Z'),
      rotulo: '10/11 a 20/11',
    });
    expect(
      resolverEscopo(
        filtrosPainelSchema.parse({ ate: '2026-11-20' }),
        AGORA,
      ).inicio.getUTCFullYear(),
    ).toBe(1970);
    expect(resolverEscopo(filtrosPainelSchema.parse({ desde: '2026-11-20' }), AGORA).fim).toEqual(
      new Date('2026-11-29T04:00:00Z'),
    );
  });
});

describe('PainelService', () => {
  it('operacional: exceções do dia, checklists atrasados, chamados e bloqueios', async () => {
    const { servico, abastecimentos } = criar();
    const p = await servico.painel(
      filtrosPainelSchema.parse({ visao: 'operacional' }),
      SERVICO,
      AGORA,
    );
    expect(p).toMatchObject({
      visao: 'operacional',
      mes: 'novembro/2026',
      totalVeiculos: 3,
      totalFiliais: 2,
    });
    if (!('checklistsAtrasados' in p)) throw new Error('visão errada');
    expect(p.kpis.map((k) => [k.rotulo, k.valor])).toEqual([
      ['Veículos ativos', '3'],
      ['Checklists em dia', '67%'],
      ['Chamados abertos', '2'],
      ['Bloqueados no Prime', '1'],
      ['Abastecimentos recusados', '1'],
    ]);
    expect(p.kpis[2]!.variacao).toBe('1 no prazo · 1 fora');
    expect(p.checklistsAtrasados.map((c) => c.placa)).toEqual(['TST0002']);
    expect(p.excecoes.map((e) => e.id)).toEqual([
      'bloq',
      'emerg-v0002',
      'checklist',
      'multa-m1',
      'cnh',
    ]);
    expect(p.excecoes[0]!.texto).toBe('1 veículo bloqueado no Prime: TST-0002');
    expect(p.alertas[0]).toMatchObject({
      tipo: 'abastecimento_recusado',
      texto: 'TST-v0002: LITROS ACIMA DO TANQUE',
    });
    expect(abastecimentos.listar).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'recusado',
        desde: new Date('2026-11-01T00:00:00Z'),
        ate: new Date('2026-11-30T00:00:00Z'),
      }),
      SERVICO,
    );
  });

  it('estratégica: consumo, custo por km, orçado × realizado e desvios', async () => {
    const { servico } = criar();
    const p = await servico.painel(
      filtrosPainelSchema.parse({ visao: 'estrategica' }),
      SERVICO,
      AGORA,
    );
    if (!('desvios' in p)) throw new Error('visão errada');
    // km/l total = 1000 km ÷ (80 + 50) L
    expect(p.consumo).toMatchObject({
      kmRodado: 1000,
      kmPorLitro: 7.69,
      custoPorKm: 0.6,
      foraDaFaixa: 1,
    });
    expect(p.orcamento.total).toMatchObject({
      previsto: 2000,
      realizado: 1200,
      desvio: 200,
      dentroDaMeta: false,
    });
    expect(p.desvios).toEqual([
      expect.objectContaining({ area: 'Serviços', categoria: 'combustivel_diesel', desvio: 200 }),
    ]);
    expect(p.kpis.find((k) => k.rotulo === 'Orçado × realizado')).toMatchObject({
      valor: '120%',
      tom: 'critico',
    });
    expect(p.excecoes[0]).toMatchObject({ origem: 'prime', tom: 'critico' });
  });

  it('diretoria: agregados por empresa e filial com a nota', async () => {
    const { servico } = criar();
    const p = await servico.painel(
      filtrosPainelSchema.parse({ visao: 'diretoria' }),
      SERVICO,
      AGORA,
    );
    if (!('porEmpresa' in p)) throw new Error('visão errada');
    expect(p.kpis.map((k) => k.rotulo)).toEqual([
      'Nota da Frota',
      'Custo por km',
      'Orçado × realizado',
    ]);
    expect(p.porFilial.map((f) => [f.filial, f.veiculos])).toEqual([
      ['Sinop', 2],
      ['Sorriso', 1],
    ]);
    expect(p.porEmpresa).toEqual([
      expect.objectContaining({ empresa: 'Amazônia Máquinas', veiculos: 3, gastoCombustivel: 900 }),
    ]);
    expect(p.notaFrota.nota).toEqual(expect.any(Number));
  });

  it('nota da frota por filial com os quatro componentes e pesos', async () => {
    const { servico } = criar();
    const n = await servico.notaFrota(filtrosNotaSchema.parse({ pesoTempo: '0' }), SERVICO, AGORA);
    expect(n.pesos.tempo_resposta).toBe(0);
    const sinop = n.filiais.find((f) => f.filial === 'Sinop')!;
    expect(sinop.componentes.map((c) => [c.codigo, c.valor])).toEqual([
      ['checklists_em_dia', 0.5],
      ['chamados_no_prazo', 1],
      ['cadastros_completos', 1],
      ['tempo_resposta', 1],
    ]);
    // (0,5 + 1 + 1) ÷ 3 × 100, tempo com peso zero
    expect(sinop.nota).toBe(83.3);
    const sorriso = n.filiais.find((f) => f.filial === 'Sorriso')!;
    expect(sorriso.componentes[2]!.valor).toBe(0);
  });
});

describe('auxiliares', () => {
  it('cadastro completo e total de consumo vazio', () => {
    expect(veiculoCompleto(veiculo('v1'))).toBe(true);
    expect(veiculoCompleto(veiculo('v1', { condutorId: null }))).toBe(false);
    expect(veiculoCompleto(veiculo('v1', { condutorId: null, uso: 'coletivo' }))).toBe(true);
    expect(totalConsumo([])).toEqual({
      litros: 0,
      valor: 0,
      kmRodado: 0,
      kmPorLitro: null,
      custoPorKm: null,
    });
  });
});

describe('escopo por setor (C4)', () => {
  const F1 = '7a000000-0000-4000-8000-000000000001';
  const SETOR = '7a000000-0000-4000-8000-0000000000d1';
  const gestor = (departamentoIds: string[], filialId: string | null = F1) =>
    ({
      ...SERVICO,
      tipo: 'pessoa',
      logtoId: 'sub-gil',
      papeis: ['gestor_filial'],
      filialId,
      departamentoIds,
    }) as Autenticado;

  it('resolverEscopo carrega a restrição da sessão', () => {
    const restricao = { filialIds: [F1], vazio: false };
    expect(resolverEscopo(filtrosPainelSchema.parse({}), AGORA, restricao).restricao).toBe(
      restricao,
    );
  });

  it.each(['operacional', 'estrategica', 'diretoria'] as const)(
    'visão %s: o gestor consulta só a filial e os setores dele',
    async (visao) => {
      const { repo, servico } = criar();
      await servico.painel(filtrosPainelSchema.parse({ visao }), gestor([SETOR]), AGORA);
      const restricao = {
        filialIds: [F1],
        departamentoIds: [SETOR],
        incluirSemDepartamento: true,
        vazio: false,
      };
      expect(repo.veiculos).toHaveBeenCalledWith(expect.objectContaining({ restricao }));
      expect(repo.filiais).toHaveBeenCalledWith(expect.objectContaining({ restricao }));
    },
  );

  it('nota da frota respeita o escopo; gestão de frota e serviço não restringem', async () => {
    const { repo, servico } = criar();
    await servico.notaFrota(filtrosNotaSchema.parse({}), gestor([]), AGORA);
    expect(repo.veiculos).toHaveBeenLastCalledWith(
      expect.objectContaining({ restricao: { filialIds: [F1], vazio: false } }),
    );
    await servico.notaFrota(filtrosNotaSchema.parse({}), SERVICO, AGORA);
    expect(repo.veiculos).toHaveBeenLastCalledWith(
      expect.objectContaining({ restricao: { vazio: false } }),
    );
  });

  it('gestor sem filial: restrição vazia (a consulta não devolve nada)', async () => {
    const { repo, servico } = criar();
    await servico.painel(filtrosPainelSchema.parse({}), gestor([SETOR], null), AGORA);
    expect(repo.veiculos).toHaveBeenCalledWith(
      expect.objectContaining({ restricao: expect.objectContaining({ vazio: true }) }),
    );
  });
});
