import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { AgenteAssinaturasRepositorioFalso } from './__fixtures__/assinaturas';
import { alterarAssinaturasSchema } from './agente-assinaturas.schema';
import {
  AgenteAssinaturasService,
  MSG_TIPO_INDISPONIVEL,
  donoDasAssinaturas,
} from './agente-assinaturas.service';

const pessoa = (papeis: string[], extra: Partial<Autenticado> = {}): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  usuarioId: 'u-ana',
  logtoId: 'sub-ana',
  papeis,
  ...extra,
});

function montar(papeis = ['gestor_filial']) {
  const repo = new AgenteAssinaturasRepositorioFalso().usuario('u-ana', { papeis });
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const service = new AgenteAssinaturasService(repo, auditoria as unknown as AuditoriaService);
  return { repo, auditoria, service };
}

const corpo = (itens: unknown[]) => alterarAssinaturasSchema.parse({ itens });

describe('donoDasAssinaturas', () => {
  it('só pessoa com usuário; token de serviço → 403', () => {
    expect(donoDasAssinaturas(pessoa(['diretoria']))).toBe('u-ana');
    expect(() => donoDasAssinaturas(SERVICO)).toThrow(ForbiddenException);
    expect(() => donoDasAssinaturas(pessoa(['admin_ti'], { usuarioId: null }))).toThrow(
      ForbiddenException,
    );
  });
});

describe('AgenteAssinaturasService', () => {
  it('lista os tipos do papel, desligados e com a agenda padrão', async () => {
    const { service } = montar();
    const r = await service.listar(pessoa(['gestor_filial']));
    expect(r.whatsapp).toEqual({ telefone: true, consentimento: true });
    expect(r.assinaturas.map((a) => [a.tipo, a.ativo, a.agenda, a.disponivel])).toEqual([
      ['semanal_filial', false, 'Toda segunda às 08:00', true],
      ['diario_bloqueios', false, 'Todo dia às 07:00', true],
    ]);
    expect(r.assinaturas[0]).toMatchObject({
      titulo: 'Resumo semanal da filial',
      horario: '08:00',
      dia: 1,
      ultimoEnvioEm: null,
    });
  });

  it('assina pela tela e cancela pelo WhatsApp, com auditoria do canal', async () => {
    const { service, auditoria, repo } = montar();
    const ligado = await service.alterar(
      corpo([{ tipo: 'semanal_filial', ativo: true }]),
      pessoa(['gestor_filial']),
    );
    expect(ligado.assinaturas.find((a) => a.tipo === 'semanal_filial')?.ativo).toBe(true);
    expect(auditoria.registrar).toHaveBeenLastCalledWith({
      atorId: 'sub-ana',
      acao: 'agente_assinatura.alterada',
      entidade: 'usuario',
      entidadeId: 'u-ana',
      dados: {
        tipo: 'semanal_filial',
        ativo: true,
        horario: '08:00',
        dia: 1,
        antes: false,
        canal: 'web',
      },
    });

    const parado = await service.alterar(
      corpo([
        { tipo: 'semanal_filial', ativo: false },
        { tipo: 'diario_bloqueios', ativo: false },
      ]),
      pessoa(['gestor_filial'], { delegado: true }),
    );
    expect(parado.assinaturas.every((a) => !a.ativo)).toBe(true);
    // o diário nunca foi ligado: desligar não grava nem audita
    expect(auditoria.registrar).toHaveBeenCalledTimes(2);
    expect(auditoria.registrar.mock.calls[1]![0].dados).toMatchObject({
      tipo: 'semanal_filial',
      ativo: false,
      antes: true,
      canal: 'whatsapp',
    });
    expect(repo.linhas).toHaveLength(1);
  });

  it('nada mudou: não grava nem audita', async () => {
    const { service, auditoria } = montar();
    await service.alterar(
      corpo([{ tipo: 'semanal_filial', ativo: true }]),
      pessoa(['gestor_filial']),
    );
    await service.alterar(
      corpo([{ tipo: 'semanal_filial', ativo: true }]),
      pessoa(['gestor_filial']),
    );
    expect(auditoria.registrar).toHaveBeenCalledTimes(1);
  });

  it('muda horário e dia mantendo o que não veio', async () => {
    const { service, repo } = montar();
    await service.alterar(
      corpo([{ tipo: 'semanal_filial', ativo: true, horario: '07:30', dia: 5 }]),
      pessoa(['gestor_filial']),
    );
    const r = await service.alterar(
      corpo([{ tipo: 'semanal_filial', ativo: true, horario: '09:00' }]),
      pessoa(['gestor_filial']),
    );
    expect(repo.linhas[0]).toMatchObject({ horario: '09:00', dia: 5 });
    expect(r.assinaturas[0]!.agenda).toBe('Toda sexta às 09:00');
  });

  it('tipo fora do papel: ligar = 403; desligar vale e o que ficou ligado aparece', async () => {
    const { service, repo } = montar(['diretoria']);
    await expect(
      service.alterar(corpo([{ tipo: 'semanal_filial', ativo: true }]), pessoa(['diretoria'])),
    ).rejects.toThrow(MSG_TIPO_INDISPONIVEL);
    // ligado quando ela era gestora de frota
    await repo.salvar('u-ana', [{ tipo: 'semanal_filial', ativo: true, horario: '08:00', dia: 1 }]);
    const r = await service.listar(pessoa(['diretoria']));
    expect(r.assinaturas.map((a) => [a.tipo, a.disponivel])).toEqual([
      ['semanal_filial', false],
      ['mensal_diretoria', true],
    ]);
    const desligado = await service.alterar(
      corpo([{ tipo: 'semanal_filial', ativo: false }]),
      pessoa(['diretoria']),
    );
    expect(desligado.assinaturas.map((a) => a.tipo)).toEqual(['mensal_diretoria']);
  });

  it('usuário inativo → 404', async () => {
    const { service, repo } = montar();
    repo.usuarios.get('u-ana')!.ativo = false;
    await expect(service.listar(pessoa(['gestor_filial']))).rejects.toThrow(NotFoundException);
    await expect(
      service.alterar(corpo([{ tipo: 'semanal_filial', ativo: true }]), pessoa(['gestor_filial'])),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('alterarAssinaturasSchema', () => {
  it('recusa agenda inválida e tipo repetido', () => {
    expect(
      alterarAssinaturasSchema.safeParse({
        itens: [{ tipo: 'mensal_diretoria', ativo: true, dia: 30 }],
      }).success,
    ).toBe(false);
    expect(
      alterarAssinaturasSchema.safeParse({
        itens: [{ tipo: 'diario_bloqueios', ativo: true, horario: '25:00' }],
      }).success,
    ).toBe(false);
    expect(
      alterarAssinaturasSchema.safeParse({
        itens: [
          { tipo: 'semanal_filial', ativo: true },
          { tipo: 'semanal_filial', ativo: false },
        ],
      }).success,
    ).toBe(false);
    expect(alterarAssinaturasSchema.safeParse({ itens: [] }).success).toBe(false);
    expect(
      alterarAssinaturasSchema.safeParse({
        itens: [{ tipo: 'diario_bloqueios', ativo: true, horario: '06:15', dia: null }],
      }).success,
    ).toBe(true);
  });
});
