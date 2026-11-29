import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import type { ManutencaoRepositorio } from './manutencao.repositorio';
import {
  criarOrdemSchema,
  filtrosRevisoesSchema,
  type ManutencaoLinha,
  type OrdemLinha,
  type RevisaoLinha,
} from './manutencao.schema';
import { ManutencaoService } from './manutencao.service';

const AGORA = new Date('2026-11-28T15:00:00Z');
const V = 'c1000000-0000-4000-8000-000000000005';
const ORDEM: OrdemLinha = {
  id: 'o1',
  codigo: 'OS-20261128-0001',
  tipo: 'manutencao',
  situacao: 'aberta',
  prioridade: 'media',
  veiculoId: V,
  placa: 'RQP3E45',
  filialId: 'f1',
  chamadoId: null,
  chamadoProtocolo: null,
  atendimentoId: null,
  titulo: 'Troca de óleo',
  descricao: null,
  prestador: null,
  responsavel: null,
  km: null,
  kmFaturado: null,
  valorPrevisto: null,
  valorFinal: null,
  abertaEm: AGORA,
  prazo: new Date('2026-11-29T00:00:00Z'),
  concluidaEm: null,
  criadoPor: 's',
  criadoPorNome: null,
  departamentoId: null,
  simulado: false,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};
const MANUT: ManutencaoLinha = {
  id: 'm1',
  veiculoId: V,
  placa: 'RQP3E45',
  ordemServicoId: null,
  tipo: 'preventiva',
  descricao: 'Óleo',
  prestador: null,
  custo: 350.5,
  quemPagou: null,
  km: 18_000,
  data: new Date('2026-11-20T00:00:00Z'),
  simulado: false,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};
const rev = (id: string, kmPrevisto: number | null, dataPrevista: Date | null): RevisaoLinha => ({
  id,
  veiculoId: V,
  placa: 'RQP3E45',
  kmAtual: 18_240,
  filialId: 'f1',
  descricao: 'Revisão',
  kmPrevisto,
  dataPrevista,
  realizada: false,
  manutencaoId: null,
  simulado: false,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
});

describe('ManutencaoService', () => {
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let registrar: ReturnType<typeof vi.fn>;
  let s: ManutencaoService;

  beforeEach(() => {
    repo = {
      veiculo: vi.fn(async (id: string) => (id === V ? { id, filialId: 'f1' } : null)),
      ordens: vi.fn().mockResolvedValue([ORDEM]),
      ordemPorId: vi.fn(async (id: string) => (id === 'o1' ? { ...ORDEM } : null)),
      criarOrdem: vi.fn(async (d) => ({ ...ORDEM, ...d })),
      atualizarOrdem: vi.fn(async (_id, d) => ({ ...ORDEM, ...d })),
      manutencoes: vi.fn().mockResolvedValue([MANUT]),
      manutencaoPorId: vi.fn(async (id: string) => (id === 'm1' ? { ...MANUT } : null)),
      criarManutencao: vi.fn(async () => MANUT),
      atualizarManutencao: vi.fn(async (_id, d) => ({ ...MANUT, ...d })),
      revisoes: vi
        .fn()
        .mockResolvedValue([
          rev('r1', 18_500, null),
          rev('r2', 30_000, new Date('2027-06-01T00:00:00Z')),
          rev('r3', 18_000, null),
        ]),
      revisaoPorId: vi.fn(async (id: string) => (id === 'r1' ? rev('r1', 18_500, null) : null)),
      criarRevisao: vi.fn(async () => rev('r9', 20_000, null)),
      atualizarRevisao: vi.fn(async () => ({ ...rev('r1', 18_500, null), realizada: true })),
    };
    registrar = vi.fn().mockResolvedValue(undefined);
    s = new ManutencaoService(
      repo as unknown as ManutencaoRepositorio,
      { registrar } as unknown as AuditoriaService,
    );
  });

  it('OS: prazo AAAA-MM-DD com situação, filial do veículo, conclusão grava a data', async () => {
    const [o] = await s.ordens({ limite: 10, offset: 0 }, AGORA);
    expect(o).toMatchObject({
      prazo: '2026-11-29',
      prazoSituacao: { situacao: 'vencendo', dias: 1 },
    });
    await s.criarOrdem(
      criarOrdemSchema.parse({ tipo: 'manutencao', titulo: 'X', veiculoId: V }),
      'sub-1',
      AGORA,
    );
    expect(repo.criarOrdem).toHaveBeenCalledWith(
      expect.objectContaining({ filialId: 'f1', prioridade: 'media' }),
      'sub-1',
      AGORA,
    );
    await expect(
      s.criarOrdem(
        criarOrdemSchema.parse({
          tipo: 'outro',
          titulo: 'X',
          veiculoId: 'c1000000-0000-4000-8000-000000000999',
        }),
        's',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    const concluida = await s.atualizarOrdem('o1', { situacao: 'concluida' }, 's', AGORA);
    expect(repo.atualizarOrdem).toHaveBeenCalledWith(
      'o1',
      { situacao: 'concluida', concluidaEm: AGORA },
      AGORA,
    );
    expect(concluida.prazoSituacao).toBeNull();
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'ordem_servico.atualizada' }),
    );
    await expect(s.ordemDetalhe('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(s.atualizarOrdem('x', { titulo: 'y' }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await s.ordemDetalhe('o1', AGORA)).codigo).toBe('OS-20261128-0001');
  });

  it('OS no escopo C4: lista restrita, detalhe e veículo de fora viram 404/400', async () => {
    const filial = { filialIds: ['f1'] };
    const [o] = await s.ordens({ limite: 10, offset: 0 }, AGORA, filial);
    expect(o).not.toHaveProperty('departamentoId');
    expect(repo.ordens).toHaveBeenLastCalledWith(
      { limite: 10, offset: 0 },
      expect.objectContaining({ filialIds: ['f1'], vazio: false }),
    );
    repo.ordens!.mockClear();
    expect(await s.ordens({ filialId: 'f2', limite: 10, offset: 0 }, AGORA, filial)).toEqual([]);
    expect(repo.ordens).not.toHaveBeenCalled();

    const outra = { filialIds: ['f2'] };
    await expect(s.ordemDetalhe('o1', AGORA, outra)).rejects.toBeInstanceOf(NotFoundException);
    await expect(s.atualizarOrdem('o1', { titulo: 'y' }, 's', AGORA, outra)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      s.criarOrdem(
        criarOrdemSchema.parse({ tipo: 'manutencao', titulo: 'X', veiculoId: V }),
        's',
        AGORA,
        outra,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    // sem veículo, a filial informada precisa estar na área
    await expect(
      s.criarOrdem(criarOrdemSchema.parse({ tipo: 'outro', titulo: 'X' }), 's', AGORA, outra),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      s.atualizarOrdem('o1', { filialId: 'f9' }, 's', AGORA, filial),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await s.ordemDetalhe('o1', AGORA, filial)).id).toBe('o1');
  });

  it('manutenção: data como dia, baixa de revisão do mesmo veículo e auditoria', async () => {
    expect((await s.manutencoes({ limite: 10, offset: 0 }))[0]!.data).toBe('2026-11-20');
    const base = { veiculoId: V, tipo: 'revisao' as const, descricao: 'R', custo: 1, data: AGORA };
    await expect(
      s.criarManutencao({ ...base, revisaoProgramadaId: 'r9' }, 's'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await s.criarManutencao({ ...base, revisaoProgramadaId: 'r1' }, 's');
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'manutencao.criada',
        dados: expect.objectContaining({ revisaoProgramadaId: 'r1' }),
      }),
    );
    expect((await s.atualizarManutencao('m1', { custo: 400 }, 's')).custo).toBe(400);
    await expect(s.manutencaoDetalhe('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(s.atualizarManutencao('x', { custo: 1 }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await s.manutencaoDetalhe('m1')).placa).toBe('RQP3E45');
  });

  it('revisões: vencimento por km ou data, filtro alerta e paginação', async () => {
    const alerta = await s.revisoes(filtrosRevisoesSchema.parse({ vencimento: 'alerta' }), AGORA);
    expect(alerta.map((r) => [r.id, r.vencimento.situacao])).toEqual([
      ['r1', 'vencendo'],
      ['r3', 'vencido'],
    ]);
    expect(
      await s.revisoes(filtrosRevisoesSchema.parse({ vencimento: 'em_dia' }), AGORA),
    ).toHaveLength(1);
    expect(
      await s.revisoes(filtrosRevisoesSchema.parse({ limite: '1', offset: '1' }), AGORA),
    ).toMatchObject([{ id: 'r2' }]);
    expect(alerta[0]).not.toHaveProperty('filialId');
    await s.criarRevisao({ veiculoId: V, descricao: 'R', kmPrevisto: 20_000 }, 's');
    expect((await s.atualizarRevisao('r1', { realizada: true }, 's')).realizada).toBe(true);
    await expect(s.revisaoDetalhe('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(s.atualizarRevisao('x', { realizada: true }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await s.revisaoDetalhe('r1', AGORA)).vencimento.kmRestante).toBe(260);
  });
});
