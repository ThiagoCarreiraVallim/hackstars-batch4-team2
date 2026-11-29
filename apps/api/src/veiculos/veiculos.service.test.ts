import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEPTO_SERVICOS,
  FILIAL_SINOP,
  FILIAL_SORRISO,
  POLO,
  UNO,
  VeiculosRepositorioFalso,
} from '../__fixtures__/veiculos';
import { DESENVOLVIMENTO, SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { VeiculosService, diferencas, paraUsuario } from './veiculos.service';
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
    expect((await servico.listar(filtros(), SERVICO)).map((v) => v.placa)).toEqual([
      'RQP3E45',
      'SBU5F67',
    ]);
    expect(await servico.listar(filtros({ filialId: FILIAL_SINOP }), SERVICO)).toHaveLength(1);
    expect(await servico.listar(filtros({ situacao: 'manutencao' }), SERVICO)).toMatchObject([
      { placa: 'SBU5F67' },
    ]);
  });

  it('detalhe e placa: 404 quando não existe; placa normalizada', async () => {
    expect((await servico.detalhe(POLO.id, SERVICO)).placa).toBe('RQP3E45');
    await expect(
      servico.detalhe('00000000-0000-4000-8000-000000000999', SERVICO),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect((await servico.porPlaca('rqp-3e45', SERVICO)).id).toBe(POLO.id);
    await expect(servico.porPlaca('XYZ9Z99', SERVICO)).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.porPlaca('123', SERVICO)).rejects.toBeInstanceOf(BadRequestException);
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

  it('código do Prime só sai com o escopo dados_pessoais:ler', async () => {
    const gestorFilial: Autenticado = {
      ...DESENVOLVIMENTO,
      papeis: ['gestor_filial'],
      escopos: [],
    };
    const [semEscopo] = await servico.listar(filtros({ filialId: FILIAL_SINOP }), SERVICO);
    expect(semEscopo!.prime).toMatchObject({ codigo: null, unidade: 'SIN01' });
    expect((await servico.detalhe(POLO.id, gestorFilial)).prime?.codigo).toBeNull();
    expect((await servico.porPlaca('RQP3E45', gestorFilial)).prime?.codigo).toBeNull();
    expect((await servico.detalhe(POLO.id, DESENVOLVIMENTO)).prime?.codigo).toBe(5);
    expect(paraUsuario({ ...POLO, prime: null }, SERVICO).prime).toBeNull();
  });

  it('diferencas ignora atualizadoEm', () => {
    expect(diferencas({ a: 1, atualizadoEm: 1 }, { a: 1, atualizadoEm: 2 })).toEqual({});
  });

  describe('escopo por setor (C4)', () => {
    const OUTRO_SETOR = '7a000000-0000-4000-8000-0000000000d2';
    const gestor = (departamentoIds: string[], filialId: string | null = FILIAL_SINOP) =>
      ({
        ...SERVICO,
        tipo: 'pessoa',
        logtoId: 'sub-gil',
        papeis: ['gestor_filial'],
        filialId,
        departamentoIds,
      }) as Autenticado;
    const frota = {
      ...SERVICO,
      tipo: 'pessoa',
      logtoId: 'sub-ana',
      papeis: ['gestao_frota'],
    } as Autenticado;

    beforeEach(() => {
      // veículo da mesma filial sem departamento e outro de outro setor
      repo.linhas.push(
        {
          ...structuredClone(POLO),
          id: 'c1000000-0000-4000-8000-000000000007',
          placa: 'AAA1A11',
          departamentoId: null,
        },
        {
          ...structuredClone(POLO),
          id: 'c1000000-0000-4000-8000-000000000008',
          placa: 'BBB2B22',
          departamentoId: OUTRO_SETOR,
        },
      );
    });

    it('gestor com setor vê a filial dele: o setor e os veículos sem setor', async () => {
      const placas = (await servico.listar(filtros(), gestor([DEPTO_SERVICOS]))).map(
        (v) => v.placa,
      );
      expect(placas).toEqual(['AAA1A11', 'RQP3E45']);
    });

    it('gestor sem setores vê a filial inteira, mas não a de outra filial', async () => {
      const placas = (await servico.listar(filtros(), gestor([]))).map((v) => v.placa);
      expect(placas).toEqual(['AAA1A11', 'BBB2B22', 'RQP3E45']);
    });

    it('filtro fora do escopo devolve lista vazia, sem erro', async () => {
      expect(await servico.listar(filtros({ filialId: FILIAL_SORRISO }), gestor([]))).toEqual([]);
      expect(
        await servico.listar(filtros({ departamentoId: OUTRO_SETOR }), gestor([DEPTO_SERVICOS])),
      ).toEqual([]);
    });

    it('gestor sem filial não vê nada (fail-closed)', async () => {
      expect(await servico.listar(filtros(), gestor([DEPTO_SERVICOS], null))).toEqual([]);
      await expect(servico.detalhe(POLO.id, gestor([], null))).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('detalhe e placa de outro setor ou de outra filial dão 404; do setor dele, 200', async () => {
      const g = gestor([DEPTO_SERVICOS]);
      expect((await servico.detalhe(POLO.id, g)).placa).toBe('RQP3E45');
      expect((await servico.porPlaca('AAA1A11', g)).placa).toBe('AAA1A11');
      await expect(
        servico.detalhe('c1000000-0000-4000-8000-000000000008', g),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(servico.porPlaca('BBB2B22', g)).rejects.toBeInstanceOf(NotFoundException);
      await expect(servico.detalhe(UNO.id, gestor([]))).rejects.toBeInstanceOf(NotFoundException);
    });

    it('gestão de frota e token de serviço veem tudo', async () => {
      expect(await servico.listar(filtros(), frota)).toHaveLength(4);
      expect(await servico.listar(filtros(), SERVICO)).toHaveLength(4);
      expect((await servico.detalhe(UNO.id, frota)).placa).toBe('SBU5F67');
    });
  });
});
