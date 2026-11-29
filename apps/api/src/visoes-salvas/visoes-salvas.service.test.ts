import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CONFIG_VISAO, VisoesSalvasRepositorioFalso } from '../__fixtures__/visoes-salvas';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { VisoesSalvasService, donoDaVisao } from './visoes-salvas.service';

const pessoa = (papeis: string[], usuarioId: string | null = 'u-1'): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  usuarioId,
  logtoId: 'sub-1',
  papeis,
});

function montar() {
  const repo = new VisoesSalvasRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const service = new VisoesSalvasService(repo, auditoria as unknown as AuditoriaService);
  return { repo, auditoria, service };
}

describe('donoDaVisao', () => {
  it('só o gestor de frota com usuário (#127); resto → 403', () => {
    expect(donoDaVisao(pessoa(['gestao_frota']))).toBe('u-1');
    expect(donoDaVisao(pessoa(['diretoria', 'gestao_frota']))).toBe('u-1');
    expect(() => donoDaVisao(pessoa(['diretoria']))).toThrow(ForbiddenException);
    expect(() => donoDaVisao(pessoa(['gestor_filial']))).toThrow(ForbiddenException);
    expect(() => donoDaVisao(pessoa(['gestao_frota'], null))).toThrow(ForbiddenException);
    expect(() => donoDaVisao(SERVICO)).toThrow('Seu perfil não usa a visão personalizada.');
  });
});

describe('VisoesSalvasService', () => {
  it('nome duplicado no banco (corrida) também vira 409', async () => {
    const { repo, service } = montar();
    vi.spyOn(repo, 'criar').mockRejectedValueOnce({ cause: { code: '23505' } });
    await expect(
      service.criar({ nome: 'X', config: CONFIG_VISAO }, pessoa(['gestao_frota'])),
    ).rejects.toThrow('Já existe uma visão com esse nome.');
    vi.spyOn(repo, 'criar').mockRejectedValueOnce(new Error('outro'));
    await expect(
      service.criar({ nome: 'X', config: CONFIG_VISAO }, pessoa(['gestao_frota'])),
    ).rejects.toThrow('outro');
  });

  it('atualizar: corrida no nome → 409; sumiu no meio → 404; outro erro sobe', async () => {
    const { repo, service } = montar();
    const v = await repo.criar('u-1', 'A', CONFIG_VISAO);
    const quem = pessoa(['gestao_frota']);
    vi.spyOn(repo, 'atualizar').mockRejectedValueOnce({ code: '23505' });
    await expect(service.atualizar(v.id, { nome: 'B' }, quem)).rejects.toThrow(
      'Já existe uma visão com esse nome.',
    );
    vi.spyOn(repo, 'atualizar').mockResolvedValueOnce(null);
    await expect(service.atualizar(v.id, { nome: 'B' }, quem)).rejects.toThrow(NotFoundException);
    vi.spyOn(repo, 'atualizar').mockRejectedValueOnce(new Error('falhou'));
    await expect(service.atualizar(v.id, { nome: 'B' }, quem)).rejects.toThrow('falhou');
  });

  it('lista só as do dono', async () => {
    const { repo, service } = montar();
    await repo.criar('u-1', 'Minha', CONFIG_VISAO);
    await repo.criar('u-2', 'De outro', CONFIG_VISAO);
    const lista = await service.listar(pessoa(['gestao_frota']));
    expect(lista.map((v) => v.nome)).toEqual(['Minha']);
  });
});
