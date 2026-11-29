import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import type { EstruturaRepositorio } from './estrutura.repositorio';
import type { FilialResposta, SubunidadeResposta } from './estrutura.schema';
import type { DepartamentoResposta } from './estrutura.schema';
import { EstruturaService, slugDoNome } from './estrutura.service';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';

const AGORA = new Date('2026-11-28T12:00:00Z');
const FILIAL: FilialResposta = {
  id: '7a000000-0000-4000-8000-000000000001',
  empresaId: null,
  nome: 'Sinop',
  cidade: 'Sinop',
  uf: 'MT',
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

const DEP: DepartamentoResposta = {
  id: 'd1000000-0000-4000-8000-000000000001',
  codigo: 'servicos',
  nome: 'Serviços',
  ativo: true,
  pessoas: 2,
  veiculos: 3,
};

const pessoa = (papeis: string[], extra: Partial<Autenticado> = {}): Autenticado => ({
  tipo: 'pessoa',
  usuarioId: 'u1',
  logtoId: 'sub-1',
  nome: 'Teste',
  email: null,
  papel: null,
  papeis,
  escopos: [],
  condutorId: null,
  filialId: 'f1',
  departamentoIds: [],
  ...extra,
});
const GESTOR_FROTA = pessoa(['gestao_frota']);

describe('slugDoNome', () => {
  it('tira acento, troca separadores por _ e limita o tamanho', () => {
    expect(slugDoNome('  Locação de Máquinas! ')).toBe('locacao_de_maquinas');
    expect(slugDoNome('Peças & Serviços')).toBe('pecas_servicos');
    expect(slugDoNome('???')).toBe('');
    expect(slugDoNome('a'.repeat(60))).toHaveLength(44);
  });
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
      departamentos: vi.fn().mockResolvedValue([DEP]),
      departamentoPorId: vi.fn(async (id: string) => (id === DEP.id ? { ...DEP } : null)),
      departamentoPorNome: vi.fn().mockResolvedValue(null),
      codigosDepartamento: vi.fn().mockResolvedValue([]),
      criarDepartamento: vi.fn(async (d: { codigo: string; nome: string }) => ({
        ...DEP,
        ...d,
        id: 'd1000000-0000-4000-8000-000000000002',
        pessoas: 0,
        veiculos: 0,
      })),
      atualizarDepartamento: vi.fn(async (_id: string, d: object) => ({ ...DEP, ...d })),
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
    expect(await servico.filiais({}, SERVICO)).toEqual([FILIAL]);
    expect(await servico.empresas()).toEqual([]);
    expect(await servico.subunidades({})).toEqual([AREA]);
  });

  it('cria e atualiza filial com auditoria das mudanças', async () => {
    await servico.criarFilial({ nome: 'Sinop', cidade: 'Sinop', uf: 'MT' }, 'sub-1', AGORA);
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'filial.criada' }));
    await servico.atualizarFilial(FILIAL.id, { nome: 'Sinop Centro' }, 'sub-1', AGORA);
    expect(registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        acao: 'filial.atualizada',
        dados: { mudancas: { nome: { antes: 'Sinop', depois: 'Sinop Centro' } } },
      }),
    );
    repo.atualizarFilial!.mockResolvedValueOnce(null);
    await expect(servico.atualizarFilial(FILIAL.id, { nome: 'x' }, 's')).rejects.toBeInstanceOf(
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

  describe('departamentos', () => {
    it('lista só ativos por padrão, para quem tem escopo de dados amplo', async () => {
      expect(await servico.departamentos({}, GESTOR_FROTA)).toEqual([DEP]);
      expect(repo.departamentos).toHaveBeenCalledWith({ incluirInativos: false, ids: undefined });
      await servico.departamentos({}, SERVICO);
      expect(repo.departamentos).toHaveBeenLastCalledWith({
        incluirInativos: false,
        ids: undefined,
      });
    });

    it('descontinuados só para quem edita (veiculos:editar)', async () => {
      await servico.departamentos({ incluirInativos: true }, GESTOR_FROTA);
      expect(repo.departamentos).toHaveBeenLastCalledWith({
        incluirInativos: true,
        ids: undefined,
      });
      await expect(
        servico.departamentos({ incluirInativos: true }, pessoa(['gestor_filial'])),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        servico.departamentos({ incluirInativos: true }, SERVICO),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('gestor de filial com setores vê só os dele; sem filial não vê nada', async () => {
      await servico.departamentos({}, pessoa(['gestor_filial'], { departamentoIds: [DEP.id] }));
      expect(repo.departamentos).toHaveBeenLastCalledWith({
        incluirInativos: false,
        ids: [DEP.id],
      });
      repo.departamentos!.mockClear();
      expect(
        await servico.departamentos({}, pessoa(['gestor_filial'], { filialId: null })),
      ).toEqual([]);
      expect(repo.departamentos).not.toHaveBeenCalled();
    });
  });

  describe('criarDepartamento', () => {
    it('gera o código a partir do nome e audita', async () => {
      const criado = await servico.criarDepartamento({ nome: 'Locação' }, GESTOR_FROTA, AGORA);
      expect(repo.criarDepartamento).toHaveBeenCalledWith(
        { codigo: 'locacao', nome: 'Locação' },
        AGORA,
      );
      expect(criado.codigo).toBe('locacao');
      expect(registrar).toHaveBeenCalledWith(
        expect.objectContaining({ acao: 'departamento.criado', atorId: 'sub-1' }),
      );
    });

    it('acrescenta _2, _3 quando o código já existe', async () => {
      repo.codigosDepartamento!.mockResolvedValueOnce(['locacao', 'locacao_2']);
      await servico.criarDepartamento({ nome: 'Locação' }, GESTOR_FROTA, AGORA);
      expect(repo.criarDepartamento).toHaveBeenCalledWith(
        { codigo: 'locacao_3', nome: 'Locação' },
        AGORA,
      );
    });

    it('nome repetido (sem diferença de caixa) dá 409 e nome sem letras dá 400', async () => {
      repo.departamentoPorNome!.mockResolvedValueOnce({ id: DEP.id });
      await expect(servico.criarDepartamento({ nome: 'serviços' }, GESTOR_FROTA)).rejects.toThrow(
        'Já existe um departamento com esse nome.',
      );
      await expect(servico.criarDepartamento({ nome: '??' }, GESTOR_FROTA)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repo.criarDepartamento).not.toHaveBeenCalled();
    });
  });

  describe('atualizarDepartamento', () => {
    it('404 se não existe', async () => {
      await expect(
        servico.atualizarDepartamento('x', { nome: 'Novo' }, GESTOR_FROTA),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('renomeia e audita de/para', async () => {
      const r = await servico.atualizarDepartamento(
        DEP.id,
        { nome: 'Serviços gerais' },
        GESTOR_FROTA,
        AGORA,
      );
      expect(repo.atualizarDepartamento).toHaveBeenCalledWith(
        DEP.id,
        { nome: 'Serviços gerais' },
        AGORA,
      );
      expect(r.nome).toBe('Serviços gerais');
      expect(registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          acao: 'departamento.renomeado',
          dados: { de: 'Serviços', para: 'Serviços gerais' },
        }),
      );
    });

    it('renomear para o nome de outro departamento dá 409', async () => {
      repo.departamentoPorNome!.mockResolvedValueOnce({ id: 'outro' });
      await expect(
        servico.atualizarDepartamento(DEP.id, { nome: 'Peças' }, GESTOR_FROTA),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repo.atualizarDepartamento).not.toHaveBeenCalled();
    });

    it('mudar só a caixa do próprio nome é permitido', async () => {
      repo.departamentoPorNome!.mockResolvedValueOnce({ id: DEP.id });
      await servico.atualizarDepartamento(DEP.id, { nome: 'SERVIÇOS' }, GESTOR_FROTA, AGORA);
      expect(repo.atualizarDepartamento).toHaveBeenCalled();
    });

    it('descontinuar em uso sem confirmar dá 409 departamento_em_uso', async () => {
      const erro = await servico
        .atualizarDepartamento(DEP.id, { ativo: false }, GESTOR_FROTA)
        .catch((e: ConflictException) => e);
      expect(erro).toBeInstanceOf(ConflictException);
      expect((erro as ConflictException).getResponse()).toMatchObject({
        codigo: 'departamento_em_uso',
        pessoas: 2,
        veiculos: 3,
      });
      expect(repo.atualizarDepartamento).not.toHaveBeenCalled();
    });

    it('descontinuar em uso com confirmar audita; sem uso não pede confirmação', async () => {
      await servico.atualizarDepartamento(
        DEP.id,
        { ativo: false, confirmar: true },
        GESTOR_FROTA,
        AGORA,
      );
      expect(registrar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          acao: 'departamento.descontinuado',
          dados: { nome: 'Serviços', pessoas: 2, veiculos: 3 },
        }),
      );
      repo.departamentoPorId!.mockResolvedValueOnce({ ...DEP, pessoas: 0, veiculos: 0 });
      await servico.atualizarDepartamento(DEP.id, { ativo: false }, GESTOR_FROTA, AGORA);
      expect(repo.atualizarDepartamento).toHaveBeenCalledTimes(2);
    });

    it('reativa e audita; sem mudança nada é gravado', async () => {
      repo.departamentoPorId!.mockResolvedValueOnce({ ...DEP, ativo: false });
      await servico.atualizarDepartamento(DEP.id, { ativo: true }, GESTOR_FROTA, AGORA);
      expect(registrar).toHaveBeenLastCalledWith(
        expect.objectContaining({ acao: 'departamento.reativado' }),
      );
      registrar.mockClear();
      repo.atualizarDepartamento!.mockClear();
      const igual = await servico.atualizarDepartamento(
        DEP.id,
        { nome: 'Serviços', ativo: true },
        GESTOR_FROTA,
      );
      expect(igual).toEqual(DEP);
      expect(repo.atualizarDepartamento).not.toHaveBeenCalled();
      expect(registrar).not.toHaveBeenCalled();
    });

    it('registra renomeação e descontinuação juntas', async () => {
      await servico.atualizarDepartamento(
        DEP.id,
        { nome: 'Outro', ativo: false, confirmar: true },
        GESTOR_FROTA,
        AGORA,
      );
      expect(registrar.mock.calls.map((c) => c[0].acao)).toEqual([
        'departamento.renomeado',
        'departamento.descontinuado',
      ]);
    });

    it('404 se some entre a leitura e a gravação', async () => {
      repo.atualizarDepartamento!.mockResolvedValueOnce(null);
      await expect(
        servico.atualizarDepartamento(DEP.id, { nome: 'Novo nome' }, GESTOR_FROTA),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('filiais com escopo (C4)', () => {
    it('gestor de filial só vê a filial dele; sem filial, lista vazia', async () => {
      const gestor = pessoa(['gestor_filial'], { filialId: FILIAL.id });
      await servico.filiais({ busca: 'sin' }, gestor);
      expect(repo.filiais).toHaveBeenLastCalledWith(
        { busca: 'sin' },
        { filialIds: [FILIAL.id], vazio: false },
      );
      repo.filiais!.mockClear();
      expect(await servico.filiais({}, pessoa(['gestor_filial'], { filialId: null }))).toEqual([]);
      expect(repo.filiais).not.toHaveBeenCalled();
    });

    it('gestão de frota e serviço veem todas', async () => {
      await servico.filiais({}, GESTOR_FROTA);
      expect(repo.filiais).toHaveBeenLastCalledWith({}, { vazio: false });
    });
  });
});
