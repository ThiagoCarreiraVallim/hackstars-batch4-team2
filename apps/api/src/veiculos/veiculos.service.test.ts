import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FILIAL_SINOP, POLO, VeiculosRepositorioFalso } from '../__fixtures__/veiculos';
import type { AuditoriaService } from '../core/auditoria.service';
import { VeiculosService, diferencas } from './veiculos.service';
import { filtrosVeiculosSchema } from './veiculos.schema';

const filtros = (f: Record<string, unknown> = {}) => filtrosVeiculosSchema.parse(f);

describe('VeiculosService', () => {
  let repo: VeiculosRepositorioFalso;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: VeiculosService;

  beforeEach(() => {
    repo = new VeiculosRepositorioFalso();
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new VeiculosService(repo, { registrar } as unknown as AuditoriaService);
  });

  it('lista com filtros por filial e situação', async () => {
    expect((await servico.listar(filtros())).map((v) => v.placa)).toEqual(['RQP3E45', 'SBU5F67']);
    expect(await servico.listar(filtros({ filialId: FILIAL_SINOP }))).toHaveLength(1);
    expect(await servico.listar(filtros({ situacao: 'manutencao' }))).toMatchObject([
      { placa: 'SBU5F67' },
    ]);
  });

  it('detalhe e placa: 404 quando não existe; placa normalizada', async () => {
    expect((await servico.detalhe(POLO.id)).placa).toBe('RQP3E45');
    await expect(servico.detalhe('00000000-0000-4000-8000-000000000999')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect((await servico.porPlaca('rqp-3e45')).id).toBe(POLO.id);
    await expect(servico.porPlaca('XYZ9Z99')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.porPlaca('123')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cria e audita', async () => {
    const agora = new Date('2026-11-28T12:00:00Z');
    const novo = await servico.criar(
      {
        placa: 'ABC1D23',
        marca: 'Fiat',
        modelo: 'Strada',
        ano: 2025,
        filialId: FILIAL_SINOP,
        departamentoId: POLO.departamentoId,
        situacao: 'ativo',
        kmAtual: 0,
        uso: 'individual',
        exigirDocumentacao: false,
        contrato: 'proprio',
      },
      'sub-1',
      agora,
    );
    expect(novo).toMatchObject({ placa: 'ABC1D23', contrato: 'proprio', criadoEm: agora });
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'veiculo.criado', atorId: 'sub-1', entidadeId: novo.id }),
    );
  });

  it('atualiza e audita só o que mudou', async () => {
    const depois = await servico.atualizar(POLO.id, { kmAtual: 18_500 }, 'servico');
    expect(depois.kmAtual).toBe(18_500);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'veiculo.atualizado',
        dados: { mudancas: { kmAtual: { antes: 18_240, depois: 18_500 } } },
      }),
    );
    await expect(
      servico.atualizar('00000000-0000-4000-8000-000000000999', { kmAtual: 1 }, 'x'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('diferencas ignora atualizadoEm', () => {
    expect(diferencas({ a: 1, atualizadoEm: 1 }, { a: 1, atualizadoEm: 2 })).toEqual({});
  });
});
