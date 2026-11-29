import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { UsuariosService } from '../auth/usuarios.service';
import type { AuditoriaService } from '../core/auditoria.service';
import type { EscopoRepositorio } from './escopo.repositorio';
import { EscopoService } from './escopo.service';

const D1 = 'd1000000-0000-4000-8000-000000000001';
const D2 = 'd1000000-0000-4000-8000-000000000002';
const F1 = '7a000000-0000-4000-8000-000000000001';
const ALVO = {
  id: 'u-alvo',
  logtoId: 'sub-gil',
  papel: 'gestor_filial',
  papeisLogto: ['gestor_filial'],
};

const pessoa = (papeis: string[], extra: Partial<Autenticado> = {}): Autenticado => ({
  tipo: 'pessoa',
  usuarioId: 'u1',
  logtoId: 'sub-ana',
  nome: 'Ana',
  email: null,
  papel: null,
  papeis,
  escopos: [],
  condutorId: null,
  filialId: F1,
  departamentoIds: [],
  ...extra,
});
const FROTA = pessoa(['gestao_frota']);

describe('EscopoService', () => {
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let registrar: ReturnType<typeof vi.fn>;
  let sincronizarUm: ReturnType<typeof vi.fn>;
  let servico: EscopoService;

  beforeEach(() => {
    repo = {
      gestoresFilial: vi.fn().mockResolvedValue([]),
      usuarioPorLogtoId: vi.fn(async (id: string) => (id === ALVO.logtoId ? { ...ALVO } : null)),
      setoresDoUsuario: vi.fn().mockResolvedValue([{ id: D1, nome: 'Serviços', ativo: true }]),
      departamentosPorIds: vi.fn(async (ids: string[]) =>
        ids.map((id) => ({ id, nome: 'X', ativo: true })),
      ),
      substituirSetores: vi.fn().mockResolvedValue(undefined),
      opcoesFiliais: vi.fn().mockResolvedValue([{ id: F1, nome: 'Sinop' }]),
      opcoesDepartamentos: vi.fn().mockResolvedValue([{ id: D1, nome: 'Serviços' }]),
    };
    registrar = vi.fn().mockResolvedValue(undefined);
    sincronizarUm = vi.fn().mockResolvedValue(undefined);
    servico = new EscopoService(
      repo as unknown as EscopoRepositorio,
      { registrar } as unknown as AuditoriaService,
      { sincronizarUm } as unknown as UsuariosService,
    );
  });

  describe('permissão', () => {
    it('só quem tem veiculos:editar ou usuarios:gerir (token de serviço e gestor de filial não)', async () => {
      await expect(servico.gestoresFilial({}, pessoa(['gestor_filial']))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(servico.gestoresFilial({}, SERVICO)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(servico.setoresDoUsuario('sub-gil', SERVICO)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(servico.definirSetores('sub-gil', [D1], SERVICO)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(repo.substituirSetores).not.toHaveBeenCalled();
    });

    it('gestão de frota e admin de TI passam', async () => {
      await servico.gestoresFilial({ filialId: F1 }, FROTA);
      expect(repo.gestoresFilial).toHaveBeenCalledWith(F1);
      await servico.gestoresFilial({}, pessoa(['admin_ti']));
    });
  });

  describe('setoresDoUsuario', () => {
    it('lista os setores; 404 se o usuário não existe', async () => {
      expect(await servico.setoresDoUsuario('sub-gil', FROTA)).toHaveLength(1);
      expect(repo.setoresDoUsuario).toHaveBeenCalledWith('u-alvo');
      await expect(servico.setoresDoUsuario('nao-existe', FROTA)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('definirSetores', () => {
    it('substitui o conjunto, audita e limpa o cache', async () => {
      const r = await servico.definirSetores('sub-gil', [D1, D2, D1], FROTA);
      expect(repo.substituirSetores).toHaveBeenCalledWith('u-alvo', [D1, D2], 'sub-ana');
      expect(registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          acao: 'usuario.setores_definidos',
          atorId: 'sub-ana',
          entidadeId: 'u-alvo',
          dados: { departamentoIds: [D1, D2] },
        }),
      );
      expect(sincronizarUm).toHaveBeenCalledWith('sub-gil');
      expect(r).toEqual([{ id: D1, nome: 'Serviços', ativo: true }]);
    });

    it('sem setor dá 422', async () => {
      await expect(servico.definirSetores('sub-gil', [], FROTA)).rejects.toThrow(
        'Escolha pelo menos um setor.',
      );
      expect(repo.substituirSetores).not.toHaveBeenCalled();
    });

    it('mais de 20 setores dá 422', async () => {
      const muitos = Array.from(
        { length: 21 },
        (_, i) => `d1000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      );
      await expect(servico.definirSetores('sub-gil', muitos, FROTA)).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
    });

    it('setor descontinuado ou inexistente dá 422', async () => {
      repo.departamentosPorIds!.mockResolvedValueOnce([{ id: D1, nome: 'X', ativo: false }]);
      await expect(servico.definirSetores('sub-gil', [D1], FROTA)).rejects.toThrow(
        'Setor descontinuado não pode ser escolhido.',
      );
      repo.departamentosPorIds!.mockResolvedValueOnce([]);
      await expect(servico.definirSetores('sub-gil', [D1], FROTA)).rejects.toThrow(
        'Setor não encontrado.',
      );
      expect(repo.substituirSetores).not.toHaveBeenCalled();
    });

    it('quem não é gestor de filial dá 422', async () => {
      repo.usuarioPorLogtoId!.mockResolvedValueOnce({
        ...ALVO,
        papel: 'condutor',
        papeisLogto: ['condutor'],
      });
      await expect(servico.definirSetores('sub-gil', [D1], FROTA)).rejects.toThrow(
        'Só gestor de filial acompanha setores.',
      );
    });

    it('aceita gestor_filial entre vários papéis do Logto', async () => {
      repo.usuarioPorLogtoId!.mockResolvedValueOnce({
        ...ALVO,
        papel: 'admin_ti',
        papeisLogto: ['admin_ti', 'gestor_filial'],
      });
      await servico.definirSetores('sub-gil', [D1], FROTA);
      expect(repo.substituirSetores).toHaveBeenCalled();
    });

    it('sem linha em usuarios, sincroniza com o Logto antes; sem achar, 404', async () => {
      repo.usuarioPorLogtoId!.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...ALVO });
      await servico.definirSetores('sub-gil', [D1], FROTA);
      expect(sincronizarUm).toHaveBeenNthCalledWith(1, 'sub-gil');

      await expect(servico.definirSetores('nao-existe', [D1], FROTA)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('falha ao sincronizar depois de gravar não desfaz nem quebra a resposta', async () => {
      sincronizarUm.mockRejectedValueOnce(new Error('logto fora'));
      await expect(servico.definirSetores('sub-gil', [D1], FROTA)).resolves.toHaveLength(1);
    });
  });

  describe('meuEscopo', () => {
    it('gestão de frota e token de serviço: tudo null, com todas as opções', async () => {
      for (const u of [FROTA, SERVICO]) {
        const r = await servico.meuEscopo(u);
        expect(r).toMatchObject({ empresaIds: null, filialIds: null, departamentoIds: null });
        expect(repo.opcoesFiliais).toHaveBeenLastCalledWith(undefined);
        expect(repo.opcoesDepartamentos).toHaveBeenLastCalledWith(undefined);
      }
    });

    it('gestor com setores: só a filial e os setores dele', async () => {
      const r = await servico.meuEscopo(pessoa(['gestor_filial'], { departamentoIds: [D1] }));
      expect(r).toEqual({
        empresaIds: null,
        filialIds: [F1],
        departamentoIds: [D1],
        filiais: [{ id: F1, nome: 'Sinop' }],
        departamentos: [{ id: D1, nome: 'Serviços' }],
      });
      expect(repo.opcoesFiliais).toHaveBeenCalledWith([F1]);
      expect(repo.opcoesDepartamentos).toHaveBeenCalledWith([D1]);
    });

    it('gestor sem setores: departamento_ids null (vê a filial inteira)', async () => {
      const r = await servico.meuEscopo(pessoa(['gestor_filial']));
      expect(r.filialIds).toEqual([F1]);
      expect(r.departamentoIds).toBeNull();
    });
  });
});
