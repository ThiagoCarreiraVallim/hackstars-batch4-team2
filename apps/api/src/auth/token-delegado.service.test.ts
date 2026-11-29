import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { UsuariosRepositorioFalso } from '../__fixtures__/usuarios';
import type { AuditoriaService } from '../core/auditoria.service';
import { AssinadorDelegado } from './token-delegado';
import { TokenDelegadoService } from './token-delegado.service';
import { DESENVOLVIMENTO, SERVICO } from './usuario-atual';

const F1 = '7a000000-0000-4000-8000-000000000001';
const D1 = '7a000000-0000-4000-8000-0000000000d1';
const AGORA = new Date('2026-11-10T12:00:00Z');

async function montar() {
  const repo = new UsuariosRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const config = configTeste();
  const service = new TokenDelegadoService(repo, auditoria as unknown as AuditoriaService, config);
  const gestor = await repo.salvarDoLogto({
    logtoId: 'sub-gestor',
    nome: 'Gestor',
    papel: 'gestor_filial',
    papeisLogto: ['gestor_filial', 'desconhecido'],
    filialId: F1,
  });
  repo.setores.set(gestor.id, [D1]);
  return {
    repo,
    auditoria,
    service,
    gestor,
    assinador: new AssinadorDelegado(config.API_SERVICE_TOKEN),
  };
}

describe('TokenDelegadoService', () => {
  it('emite para o usuário com papel, escopos do papel, filial e setores; audita', async () => {
    const { service, gestor, auditoria, assinador } = await montar();
    const r = await service.emitir(gestor.id, SERVICO, AGORA);
    expect(r).toMatchObject({
      tipo: 'Bearer',
      expiraEmSegundos: 900,
      expiraEm: new Date('2026-11-10T12:15:00Z'),
      usuario: { id: gestor.id, papel: 'gestor_filial', filialId: F1, departamentoIds: [D1] },
    });
    const sessao = await assinador.verificar(r.token, AGORA);
    expect(sessao).toMatchObject({
      tipo: 'pessoa',
      logtoId: 'sub-gestor',
      papeis: ['gestor_filial'],
      filialId: F1,
      departamentoIds: [D1],
      delegado: true,
    });
    expect(sessao.escopos).toContain('painel:ler');
    expect(sessao.escopos).not.toContain('dados_pessoais:ler');
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        atorId: 'servico',
        acao: 'agente.token_delegado',
        entidade: 'usuario',
        entidadeId: gestor.id,
      }),
    );
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain(r.token);
  });

  it('só o token de serviço emite', async () => {
    const { service, gestor } = await montar();
    await expect(service.emitir(gestor.id, DESENVOLVIMENTO)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const pessoa = { ...SERVICO, tipo: 'pessoa' as const, logtoId: 'sub-x' };
    await expect(service.emitir(gestor.id, pessoa)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('404 sem usuário; 422 inativo ou sem papel; papel do banco quando o Logto não traz', async () => {
    const { service, repo } = await montar();
    await expect(
      service.emitir('00000000-0000-4000-8000-000000000999', SERVICO),
    ).rejects.toBeInstanceOf(NotFoundException);
    const inativo = await repo.salvarDoLogto({ logtoId: 'i', papeisLogto: [], ativo: false });
    await expect(service.emitir(inativo.id, SERVICO)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    const semPapel = await repo.salvarDoLogto({ logtoId: 's', papeisLogto: [] });
    await expect(service.emitir(semPapel.id, SERVICO)).rejects.toThrow('Usuário sem papel.');
    const soBanco = await repo.salvarDoLogto({
      logtoId: 'b',
      papel: 'diretoria',
      papeisLogto: [],
    });
    expect((await service.emitir(soBanco.id, SERVICO)).usuario.papel).toBe('diretoria');
  });
});
