import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import {
  CotasRepositorioFalso,
  PESSOA_COM_COTA,
  PESSOA_INEXISTENTE,
  PESSOA_SEM_COTA,
} from './__fixtures__/cotas';
import { CotasService } from './cotas.service';

const pessoa = (escopos: string[]): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-teste',
  escopos,
});

describe('CotasService', () => {
  let repo: CotasRepositorioFalso;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: CotasService;

  beforeEach(() => {
    repo = new CotasRepositorioFalso();
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new CotasService(repo, { registrar } as unknown as AuditoriaService);
  });

  it('soma só os aprovados da pessoa no mês de Cuiabá (23:30 de 30/11 conta em novembro)', async () => {
    expect(await servico.consultar(PESSOA_COM_COTA, '2026-11', SERVICO)).toEqual({
      pessoaId: PESSOA_COM_COTA,
      mes: '2026-11',
      cotaLitrosMes: 120,
      consumidoLitros: 85.4,
      restanteLitros: 34.6,
      percentualUsado: 71.2,
      situacao: 'ok',
      abastecimentos: 2,
    });
    expect((await servico.consultar(PESSOA_COM_COTA, '2026-10', SERVICO)).consumidoLitros).toBe(30);
  });

  it('mês padrão = mês atual em Cuiabá', async () => {
    const r = await servico.consultar(
      PESSOA_COM_COTA,
      undefined,
      SERVICO,
      new Date('2026-12-01T03:59:00Z'),
    );
    expect(r.mes).toBe('2026-11');
  });

  it('sem cota e pessoa inexistente', async () => {
    expect((await servico.consultar(PESSOA_SEM_COTA, '2026-11', SERVICO)).situacao).toBe(
      'sem_cota',
    );
    await expect(servico.consultar(PESSOA_INEXISTENTE, '2026-11', SERVICO)).rejects.toThrow(
      new NotFoundException('Pessoa não encontrada.'),
    );
  });

  it('leitura: serviço, gestão (checklists:ler/painel:ler) ou a própria pessoa', async () => {
    const ok = { cotaLitrosMes: 120 };
    await expect(servico.consultar(PESSOA_COM_COTA, '2026-11', SERVICO)).resolves.toMatchObject(ok);
    for (const escopo of ['checklists:ler', 'painel:ler']) {
      await expect(
        servico.consultar(PESSOA_COM_COTA, '2026-11', pessoa([escopo])),
      ).resolves.toMatchObject(ok);
    }
    const condutor = (condutorId: string | null): Autenticado => ({
      ...pessoa(['veiculos:ler']),
      papel: 'condutor',
      papeis: ['condutor'],
      condutorId,
    });
    await expect(
      servico.consultar(PESSOA_COM_COTA, '2026-11', condutor(PESSOA_COM_COTA)),
    ).resolves.toMatchObject(ok);
    for (const outro of [condutor(PESSOA_SEM_COTA), condutor(null), pessoa([])]) {
      await expect(servico.consultar(PESSOA_COM_COTA, '2026-11', outro)).rejects.toThrow(
        new ForbiddenException('Você só pode consultar a sua própria cota de combustível.'),
      );
    }
  });

  it('definir grava a cota e audita antes/depois', async () => {
    const r = await servico.definir(
      PESSOA_SEM_COTA,
      90,
      pessoa(['veiculos:editar']),
      new Date('2026-11-15T12:00:00Z'),
    );
    expect(r).toMatchObject({ cotaLitrosMes: 90, mes: '2026-11', consumidoLitros: 50 });
    expect(registrar).toHaveBeenCalledWith({
      atorId: 'sub-teste',
      acao: 'condutor.cota_alterada',
      entidade: 'condutor',
      entidadeId: PESSOA_SEM_COTA,
      dados: { antes: null, depois: 90 },
    });
    await expect(servico.definir(PESSOA_INEXISTENTE, 10, SERVICO)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
