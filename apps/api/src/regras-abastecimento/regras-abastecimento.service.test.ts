import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import type { RegrasAbastecimentoRepositorio } from './regras-abastecimento.repositorio';
import { criarRegraSchema, type RegraResposta } from './regras-abastecimento.schema';
import { RegrasAbastecimentoService } from './regras-abastecimento.service';

const AGORA = new Date('2026-11-28T12:00:00Z');
const GERAL: RegraResposta = {
  id: '7b000000-0000-4000-8000-000000000001',
  escopo: 'geral',
  filialId: null,
  veiculoId: null,
  horaInicio: '05:00',
  horaFim: '21:00',
  fusoHorario: 'America/Cuiaba',
  intervaloMinimoMin: 120,
  maxPorDia: 3,
  faixasKmL: {},
  ativo: true,
  versao: 1,
  atualizadoPor: 'seed',
  atualizadoPorNome: null,
  simulado: true,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};
const FILIAL = {
  ...GERAL,
  id: '7b000000-0000-4000-8000-000000000002',
  escopo: 'filial' as const,
  filialId: 'f1',
};
const TANQUE = {
  id: 't1',
  marca: 'Fiat',
  modelo: 'Strada',
  capacidadeL: 58,
  veiculos: 2,
  simulado: true,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};
const TANQUE_VEICULO = {
  veiculoId: 'v1',
  placa: 'TST1A23',
  marca: 'Fiat',
  modelo: 'Strada',
  capacidadeVeiculoL: 60,
  capacidadeModeloL: 58,
  capacidadeEfetivaL: 60,
};

describe('RegrasAbastecimentoService', () => {
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: RegrasAbastecimentoService;

  beforeEach(() => {
    repo = {
      listar: vi.fn().mockResolvedValue([GERAL, FILIAL]),
      porId: vi.fn(async (id: string) => [GERAL, FILIAL].find((r) => r.id === id) ?? null),
      criar: vi.fn(async (d) => ({ ...GERAL, ...d })),
      atualizar: vi.fn(async (_id, d) => ({ ...GERAL, ...d, versao: 2 })),
      veiculo: vi.fn(async (id: string) => (id === 'v1' ? { id: 'v1', filialId: 'f1' } : null)),
      tanques: vi.fn().mockResolvedValue([TANQUE]),
      tanquePorId: vi.fn(async (id: string) => (id === 't1' ? TANQUE : null)),
      criarTanque: vi.fn(async () => TANQUE),
      atualizarTanque: vi.fn(async (_id, d) => ({ ...TANQUE, ...d })),
      removerTanque: vi.fn().mockResolvedValue(true),
      tanquesVeiculos: vi.fn().mockResolvedValue({ itens: [TANQUE_VEICULO], total: 1 }),
      tanqueVeiculo: vi.fn(async (id: string) => (id === 'v1' ? TANQUE_VEICULO : null)),
      definirTanqueVeiculo: vi.fn(async (_id: string, cap: number | null) => ({
        ...TANQUE_VEICULO,
        capacidadeVeiculoL: cap,
        capacidadeEfetivaL: cap ?? 58,
      })),
    };
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new RegrasAbastecimentoService(
      repo as unknown as RegrasAbastecimentoRepositorio,
      { registrar } as unknown as AuditoriaService,
    );
  });

  it('valida escopo × alvo e janela no schema', () => {
    expect(criarRegraSchema.safeParse({ escopo: 'filial' }).success).toBe(false);
    expect(criarRegraSchema.safeParse({ escopo: 'geral', veiculoId: GERAL.id }).success).toBe(
      false,
    );
    expect(criarRegraSchema.safeParse({ horaInicio: '22:00', horaFim: '05:00' }).success).toBe(
      false,
    );
    expect(criarRegraSchema.parse({})).toMatchObject({
      escopo: 'geral',
      maxPorDia: 3,
      horaInicio: '05:00',
    });
    expect(criarRegraSchema.safeParse({ faixasKmL: { diesel: { min: 9, max: 5 } } }).success).toBe(
      false,
    );
  });

  it('vigente: a mais específica; 404 sem veículo ou sem regra', async () => {
    expect((await servico.vigente('v1')).id).toBe(FILIAL.id);
    await expect(servico.vigente('v9')).rejects.toBeInstanceOf(NotFoundException);
    repo.listar!.mockResolvedValueOnce([]);
    await expect(servico.vigente('v1')).rejects.toBeInstanceOf(NotFoundException);
    expect(await servico.listar({})).toHaveLength(2);
    await expect(servico.detalhe('x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cria, edita (versão), desativa e audita', async () => {
    await expect(
      servico.criar(criarRegraSchema.parse({ escopo: 'veiculo', veiculoId: GERAL.id }), 's'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await servico.criar(criarRegraSchema.parse({ maxPorDia: 2 }), 'sub-1', AGORA);
    expect(repo.criar).toHaveBeenCalledWith(
      expect.objectContaining({ maxPorDia: 2 }),
      'sub-1',
      AGORA,
    );
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'regra_abastecimento.criada' }),
    );

    await expect(servico.atualizar(GERAL.id, { horaFim: '04:00' }, 's')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const editada = await servico.atualizar(GERAL.id, { maxPorDia: 4 }, 's', AGORA);
    expect(editada.versao).toBe(2);
    expect(registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        acao: 'regra_abastecimento.atualizada',
        dados: { mudancas: expect.objectContaining({ maxPorDia: { antes: 3, depois: 4 } }) },
      }),
    );
    await servico.desativar(GERAL.id, 's');
    expect(registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({ acao: 'regra_abastecimento.desativada' }),
    );
    repo.atualizar!.mockResolvedValueOnce(null);
    await expect(servico.atualizar(GERAL.id, { maxPorDia: 1 }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('tanques: CRUD auditado e 404', async () => {
    expect(await servico.tanques({})).toEqual([TANQUE]);
    await servico.criarTanque({ marca: 'Fiat', modelo: 'Strada', capacidadeL: 58 }, 's');
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'tanque_modelo.criado' }),
    );
    const depois = await servico.atualizarTanque('t1', { capacidadeL: 55 }, 's');
    expect(depois.capacidadeL).toBe(55);
    await servico.removerTanque('t1', 's');
    expect(registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({ acao: 'tanque_modelo.removido' }),
    );
    await expect(servico.tanque('x')).rejects.toBeInstanceOf(NotFoundException);
    repo.removerTanque!.mockResolvedValueOnce(false);
    await expect(servico.removerTanque('t1', 's')).rejects.toBeInstanceOf(NotFoundException);
    repo.atualizarTanque!.mockResolvedValueOnce(null);
    await expect(servico.atualizarTanque('t1', { capacidadeL: 1 }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('tanque por veículo: lista, grava com auditoria antes/depois e 404', async () => {
    const area = { incluirSemDepartamento: false, vazio: false };
    const filtros = { pagina: 1, porPagina: 40 };
    expect(await servico.tanquesVeiculos(filtros, area)).toEqual({
      itens: [TANQUE_VEICULO],
      total: 1,
    });
    expect(repo.tanquesVeiculos).toHaveBeenCalledWith(filtros, area);
    const depois = await servico.definirTanqueVeiculo(
      'v1',
      { capacidadeTanqueL: null },
      's',
      AGORA,
    );
    expect(depois.capacidadeEfetivaL).toBe(58);
    expect(repo.definirTanqueVeiculo).toHaveBeenCalledWith('v1', null, AGORA);
    expect(registrar).toHaveBeenLastCalledWith({
      atorId: 's',
      acao: 'veiculo.tanque_alterado',
      entidade: 'veiculo',
      entidadeId: 'v1',
      dados: {
        placa: 'TST1A23',
        antes: { capacidadeTanqueL: 60 },
        depois: { capacidadeTanqueL: null },
        capacidadeModeloL: 58,
      },
    });
    await expect(
      servico.definirTanqueVeiculo('v9', { capacidadeTanqueL: 50 }, 's'),
    ).rejects.toBeInstanceOf(NotFoundException);
    repo.definirTanqueVeiculo!.mockResolvedValueOnce(null);
    await expect(
      servico.definirTanqueVeiculo('v1', { capacidadeTanqueL: 50 }, 's'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
