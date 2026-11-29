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
import {
  EscopoService,
  MSG_NAO_GESTOR,
  MSG_SEM_SETOR,
  MSG_SETOR_DESCONTINUADO,
  podeDefinirSetores,
} from './escopo.service';

const F1 = '7a000000-0000-4000-8000-000000000001';
const SERVICOS = { id: '7a000000-0000-4000-8000-0000000000d1', nome: 'Serviços', ativo: true };
const ANTIGO = { id: '7a000000-0000-4000-8000-0000000000d9', nome: 'Antigo', ativo: false };
const GESTOR = {
  id: '00000000-0000-4000-8000-000000000001',
  papel: 'gestor_filial',
  papeisLogto: [],
};

const pessoa = (papeis: string[], extra: Partial<Autenticado> = {}): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-ator',
  papeis,
  ...extra,
});
const frota = pessoa(['gestao_frota']);

describe('EscopoService', () => {
  let repo: Record<keyof EscopoRepositorio, ReturnType<typeof vi.fn>>;
  let usuarios: { sincronizarUm: ReturnType<typeof vi.fn> };
  let registrar: ReturnType<typeof vi.fn>;
  let servico: EscopoService;

  beforeEach(() => {
    repo = {
      gestoresFilial: vi.fn().mockResolvedValue([]),
      usuarioPorLogtoId: vi.fn(async (id: string) => (id === 'sub-gestor' ? { ...GESTOR } : null)),
      setoresDoUsuario: vi.fn().mockResolvedValue([SERVICOS]),
      departamentosPorIds: vi.fn(async (ids: string[]) =>
        [SERVICOS, ANTIGO].filter((d) => ids.includes(d.id)),
      ),
      definirSetores: vi.fn().mockResolvedValue(undefined),
      filiais: vi.fn().mockResolvedValue([{ id: F1, nome: 'Sinop' }]),
      departamentos: vi.fn().mockResolvedValue([{ id: SERVICOS.id, nome: 'Serviços' }]),
    };
    usuarios = { sincronizarUm: vi.fn().mockResolvedValue(undefined) };
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new EscopoService(
      repo as unknown as EscopoRepositorio,
      usuarios as unknown as UsuariosService,
      { registrar } as unknown as AuditoriaService,
    );
  });

  it('permissão: veiculos:editar ou usuarios:gerir', () => {
    expect(podeDefinirSetores(frota)).toBe(true);
    expect(podeDefinirSetores(pessoa(['admin_ti']))).toBe(false);
    expect(podeDefinirSetores(pessoa(['gestor_filial']))).toBe(false);
    expect(podeDefinirSetores(SERVICO)).toBe(false);
    expect(() => servico.gestoresFilial(undefined, pessoa(['diretoria']))).toThrow(
      ForbiddenException,
    );
  });

  it('lista gestores (com filtro de filial) e setores de um usuário', async () => {
    await servico.gestoresFilial(F1, frota);
    expect(repo.gestoresFilial).toHaveBeenCalledWith(F1);
    expect(await servico.setores('sub-gestor', frota)).toEqual([SERVICOS]);
    expect(repo.setoresDoUsuario).toHaveBeenCalledWith(GESTOR.id);
  });

  it('define os setores numa transação, audita e limpa o cache', async () => {
    const r = await servico.definirSetores('sub-gestor', [SERVICOS.id], frota);
    expect(r).toEqual([SERVICOS]);
    expect(repo.definirSetores).toHaveBeenCalledWith(GESTOR.id, [SERVICOS.id], 'sub-ator');
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'usuario.setores_definidos',
        entidadeId: GESTOR.id,
        dados: { departamentoIds: [SERVICOS.id] },
      }),
    );
    expect(usuarios.sincronizarUm).toHaveBeenCalledWith('sub-gestor');
  });

  it('422: vazio, mais de 20, inexistente, descontinuado e alvo que não é gestor', async () => {
    await expect(servico.definirSetores('sub-gestor', [], frota)).rejects.toThrow(MSG_SEM_SETOR);
    const muitos = Array.from({ length: 21 }, (_, i) => `id-${i}`);
    await expect(servico.definirSetores('sub-gestor', muitos, frota)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    await expect(
      servico.definirSetores('sub-gestor', ['7a000000-0000-4000-8000-0000000000ff'], frota),
    ).rejects.toThrow('Setor não encontrado.');
    await expect(servico.definirSetores('sub-gestor', [ANTIGO.id], frota)).rejects.toThrow(
      MSG_SETOR_DESCONTINUADO,
    );
    repo.usuarioPorLogtoId.mockResolvedValueOnce({ ...GESTOR, papel: 'condutor', papeisLogto: [] });
    await expect(servico.definirSetores('sub-gestor', [SERVICOS.id], frota)).rejects.toThrow(
      MSG_NAO_GESTOR,
    );
    // papel de gestor só no Logto também vale
    repo.usuarioPorLogtoId.mockResolvedValueOnce({
      ...GESTOR,
      papel: 'condutor',
      papeisLogto: ['gestor_filial'],
    });
    await servico.definirSetores('sub-gestor', [SERVICOS.id], frota);
    expect(repo.definirSetores).toHaveBeenCalledTimes(1);
  });

  it('usuário sem linha: sincroniza do Logto antes; se não existe, 404', async () => {
    repo.usuarioPorLogtoId.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...GESTOR });
    await servico.definirSetores('sub-novo', [SERVICOS.id], frota);
    expect(usuarios.sincronizarUm).toHaveBeenNthCalledWith(1, 'sub-novo');
    await expect(servico.setores('sub-nada', frota)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('/me/escopo: null = sem restrição; gestor recebe só a área dele', async () => {
    expect(await servico.meuEscopo(frota)).toMatchObject({
      empresaIds: null,
      filialIds: null,
      departamentoIds: null,
    });
    expect(repo.filiais).toHaveBeenLastCalledWith(undefined);
    expect(repo.departamentos).toHaveBeenLastCalledWith(undefined);

    const gestor = pessoa(['gestor_filial'], { filialId: F1, departamentoIds: [SERVICOS.id] });
    expect(await servico.meuEscopo(gestor)).toEqual({
      empresaIds: null,
      filialIds: [F1],
      departamentoIds: [SERVICOS.id],
      filiais: [{ id: F1, nome: 'Sinop' }],
      departamentos: [{ id: SERVICOS.id, nome: 'Serviços' }],
    });
    expect(repo.filiais).toHaveBeenLastCalledWith([F1]);
    expect(repo.departamentos).toHaveBeenLastCalledWith([SERVICOS.id]);
  });
});
