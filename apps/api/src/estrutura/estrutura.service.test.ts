import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import type { EstruturaRepositorio } from './estrutura.repositorio';
import type { DepartamentoResposta, FilialResposta, SubunidadeResposta } from './estrutura.schema';
import { EstruturaService } from './estrutura.service';

const GESTAO: Autenticado = {
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-1',
  papel: 'gestao_frota',
  papeis: ['gestao_frota'],
};

const AGORA = new Date('2026-11-28T12:00:00Z');
const FILIAL: FilialResposta = {
  id: '7a000000-0000-4000-8000-000000000001',
  empresaId: null,
  nome: 'Sinop',
  cidade: 'Sinop',
  uf: 'MT',
  unidadePrime: null,
  veiculos: 3,
  simulado: true,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};
const AREA: SubunidadeResposta = {
  id: 'e2000000-0000-4000-8000-000000000006',
  tipo: 'centro_custo',
  codigo: 'servicos',
  nome: 'Serviços',
  paiId: null,
  filialId: null,
  ativo: true,
  veiculos: 0,
  simulado: true,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
};

const SERVICOS: DepartamentoResposta = {
  id: '7a000000-0000-4000-8000-0000000000d1',
  codigo: 'servicos',
  nome: 'Serviços',
  ativo: true,
  pessoas: 2,
  veiculos: 3,
};
const pessoa = (papel: string): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: `sub-${papel}`,
  papeis: [papel],
});

describe('EstruturaService', () => {
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: EstruturaService;

  beforeEach(() => {
    repo = {
      empresas: vi.fn().mockResolvedValue([]),
      empresaPorId: vi.fn().mockResolvedValue(null),
      filiais: vi.fn().mockResolvedValue([FILIAL]),
      filialPorId: vi.fn(async (id: string) => (id === FILIAL.id ? { ...FILIAL } : null)),
      criarFilial: vi.fn(async () => FILIAL),
      atualizarFilial: vi.fn(async () => ({ ...FILIAL, nome: 'Sinop Centro' })),
      departamentos: vi.fn().mockResolvedValue([]),
      departamentoPorId: vi.fn(async (id: string) => (id === SERVICOS.id ? { ...SERVICOS } : null)),
      departamentoPorNome: vi.fn().mockResolvedValue(null),
      codigosDepartamento: vi.fn().mockResolvedValue(['servicos', 'locacao']),
      criarDepartamento: vi.fn(async (d: { codigo: string; nome: string }) => ({
        ...SERVICOS,
        id: '7a000000-0000-4000-8000-0000000000d2',
        ...d,
        pessoas: 0,
        veiculos: 0,
      })),
      atualizarDepartamento: vi.fn(async (_id: string, d: object) => ({ ...SERVICOS, ...d })),
      subunidades: vi.fn().mockResolvedValue([AREA]),
      subunidadePorId: vi.fn(async (id: string) => (id === AREA.id ? { ...AREA } : null)),
      criarSubunidade: vi.fn(async () => AREA),
      atualizarSubunidade: vi.fn(async () => ({ ...AREA, ativo: false })),
    };
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new EstruturaService(
      repo as unknown as EstruturaRepositorio,
      { registrar } as unknown as AuditoriaService,
    );
  });

  it('404 de empresa, filial e subunidade', async () => {
    await expect(servico.empresa('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.filial('x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.subunidade('x')).rejects.toBeInstanceOf(NotFoundException);
    expect(await servico.filiais({})).toEqual([FILIAL]);
    await expect(servico.filial(FILIAL.id, { filialIds: ['outra'] })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await servico.filial(FILIAL.id, { filialIds: [FILIAL.id] })).toEqual(FILIAL);
    expect(await servico.filiais({}, { filialIds: [] })).toEqual([]);
    await servico.filiais({}, { filialIds: [FILIAL.id] });
    expect(repo.filiais).toHaveBeenLastCalledWith(
      {},
      expect.objectContaining({ filialIds: [FILIAL.id] }),
    );
    expect(await servico.empresas()).toEqual([]);
    expect(await servico.departamentos()).toEqual([]);
    expect(await servico.subunidades({})).toEqual([AREA]);
  });

  it('cria filial e corrige só com gestão de frota, com antes e depois', async () => {
    await servico.criarFilial({ nome: 'Sinop', cidade: 'Sinop', uf: 'MT' }, 'sub-1', AGORA);
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'filial.criada' }));
    await servico.atualizarFilial(FILIAL.id, { nome: 'Sinop Centro' }, GESTAO, AGORA);
    expect(registrar).toHaveBeenLastCalledWith({
      atorId: 'sub-1',
      acao: 'filial.corrigida',
      entidade: 'filial',
      entidadeId: FILIAL.id,
      dados: {
        antes: FILIAL,
        depois: { ...FILIAL, nome: 'Sinop Centro' },
        mudancas: { nome: { antes: 'Sinop', depois: 'Sinop Centro' } },
      },
    });
    await expect(
      servico.atualizarFilial(FILIAL.id, { nome: 'x' }, { ...GESTAO, papeis: ['gestor_filial'] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      servico.atualizarFilial(FILIAL.id, { empresaId: 'e-nao-existe' }, GESTAO),
    ).rejects.toBeInstanceOf(NotFoundException);
    repo.atualizarFilial!.mockResolvedValueOnce(null);
    await expect(servico.atualizarFilial(FILIAL.id, { nome: 'x' }, GESTAO)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('subunidade: pai precisa existir e não pode ser ela mesma', async () => {
    await expect(
      servico.criarSubunidade(
        { tipo: 'centro_custo', codigo: 'x', nome: 'X', ativo: true, paiId: 'nao-existe' },
        's',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await servico.criarSubunidade(
      { tipo: 'centro_custo', codigo: 'x', nome: 'X', ativo: true, paiId: AREA.id },
      's',
    );
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'subunidade.criada' }));
    await expect(
      servico.atualizarSubunidade(AREA.id, { paiId: AREA.id }, 's'),
    ).rejects.toBeInstanceOf(BadRequestException);
    const depois = await servico.atualizarSubunidade(AREA.id, { ativo: false }, 's');
    expect(depois.ativo).toBe(false);
    repo.atualizarSubunidade!.mockResolvedValueOnce(null);
    await expect(servico.atualizarSubunidade(AREA.id, { ativo: true }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  describe('departamentos (C4)', () => {
    it('lista ativos; descontinuados só com veiculos:editar; gestor vê os setores dele', async () => {
      await servico.departamentos({ incluirInativos: false }, pessoa('gestor_filial'), {
        filialIds: ['f'],
        departamentoIds: [SERVICOS.id],
      });
      expect(repo.departamentos).toHaveBeenLastCalledWith({
        incluirInativos: false,
        ids: [SERVICOS.id],
      });
      expect(() =>
        servico.departamentos({ incluirInativos: true }, pessoa('gestor_filial')),
      ).toThrow(ForbiddenException);
      expect(() => servico.departamentos({ incluirInativos: true })).toThrow(ForbiddenException);
      await servico.departamentos({ incluirInativos: true }, pessoa('gestao_frota'));
      expect(repo.departamentos).toHaveBeenLastCalledWith({
        incluirInativos: true,
        ids: undefined,
      });
    });

    it('cria com slug livre e audita; nome duplicado = 409', async () => {
      const novo = await servico.criarDepartamento({ nome: 'Locação' }, 'sub-1', AGORA);
      expect(repo.criarDepartamento).toHaveBeenCalledWith(
        { codigo: 'locacao_2', nome: 'Locação' },
        AGORA,
      );
      expect(registrar).toHaveBeenCalledWith(
        expect.objectContaining({ acao: 'departamento.criado', entidadeId: novo.id }),
      );
      repo.departamentoPorNome!.mockResolvedValueOnce({ id: SERVICOS.id });
      await expect(servico.criarDepartamento({ nome: 'serviços' }, 'sub-1', AGORA)).rejects.toThrow(
        'Já existe um departamento com esse nome.',
      );
    });

    it('renomeia (409 se outro tem o nome) e audita de/para', async () => {
      repo.departamentoPorNome!.mockResolvedValueOnce({ id: 'outro' });
      await expect(
        servico.atualizarDepartamento(SERVICOS.id, { nome: 'Peças', confirmar: false }, 'sub-1'),
      ).rejects.toBeInstanceOf(ConflictException);
      // trocar só a caixa do próprio nome não conflita
      repo.departamentoPorNome!.mockResolvedValueOnce({ id: SERVICOS.id });
      await servico.atualizarDepartamento(
        SERVICOS.id,
        { nome: 'SERVIÇOS', confirmar: false },
        'sub-1',
      );
      expect(registrar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          acao: 'departamento.renomeado',
          dados: { de: 'Serviços', para: 'SERVIÇOS' },
        }),
      );
    });

    it('descontinuar em uso pede confirmação; depois audita', async () => {
      const erro = await servico
        .atualizarDepartamento(SERVICOS.id, { ativo: false, confirmar: false }, 'sub-1')
        .catch((e: ConflictException) => e);
      expect(erro).toBeInstanceOf(ConflictException);
      expect((erro as ConflictException).getResponse()).toMatchObject({
        codigo: 'departamento_em_uso',
        pessoas: 2,
        veiculos: 3,
      });
      expect(repo.atualizarDepartamento).not.toHaveBeenCalled();
      await servico.atualizarDepartamento(SERVICOS.id, { ativo: false, confirmar: true }, 'sub-1');
      expect(registrar).toHaveBeenLastCalledWith(
        expect.objectContaining({ acao: 'departamento.descontinuado' }),
      );
    });

    it('reativa; sem mudança não grava; 404', async () => {
      repo.departamentoPorId!.mockResolvedValueOnce({ ...SERVICOS, ativo: false });
      await servico.atualizarDepartamento(SERVICOS.id, { ativo: true, confirmar: false }, 'sub-1');
      expect(registrar).toHaveBeenLastCalledWith(
        expect.objectContaining({ acao: 'departamento.reativado' }),
      );
      registrar.mockClear();
      repo.atualizarDepartamento!.mockClear();
      const igual = await servico.atualizarDepartamento(
        SERVICOS.id,
        { nome: 'Serviços', ativo: true, confirmar: false },
        'sub-1',
      );
      expect(igual).toEqual(SERVICOS);
      expect(repo.atualizarDepartamento).not.toHaveBeenCalled();
      expect(registrar).not.toHaveBeenCalled();
      await expect(
        servico.atualizarDepartamento('x', { ativo: true, confirmar: false }, 'sub-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      repo.atualizarDepartamento!.mockResolvedValueOnce(null);
      await expect(
        servico.atualizarDepartamento(SERVICOS.id, { ativo: false, confirmar: true }, 'sub-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
