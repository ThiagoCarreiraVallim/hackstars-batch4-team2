import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DESENVOLVIMENTO, type Autenticado } from '../auth/usuario-atual';
import { NAO_EXISTE, PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import type { AuditoriaService } from '../core/auditoria.service';
import { CK, ChecklistKmRepositorioFalso, FEITO } from '../__fixtures__/checklist-km';
import { ChecklistKmService, corrigirKmSchema } from './checklist-km.service';

const condutor = (condutorId: string | null): Autenticado => ({
  tipo: 'pessoa',
  usuarioId: null,
  logtoId: 'sub-condutor',
  nome: null,
  email: null,
  papel: 'condutor',
  papeis: ['condutor'],
  escopos: [],
  condutorId,
  filialId: null,
  departamentoIds: [],
  trocarSenha: false,
});

describe('ChecklistKmService', () => {
  let repo: ChecklistKmRepositorioFalso;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: ChecklistKmService;
  beforeEach(() => {
    repo = new ChecklistKmRepositorioFalso();
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new ChecklistKmService(repo, { registrar } as unknown as AuditoriaService);
  });

  it('quem fez corrige dentro de 2 h e audita de/para/fonte', async () => {
    const r = await servico.corrigir(
      CK,
      { km: 18_420, fonte: 'ia' },
      condutor(PESSOAS.thiago),
      new Date(FEITO.getTime() + 60 * 60 * 1000),
    );
    expect(r).toEqual({ id: CK, km: 18_420, fonte: 'ia' });
    expect(repo.correcoes).toEqual([
      { checklistId: CK, veiculoId: VEICULOS.polo, condutorId: PESSOAS.thiago, km: 18_420 },
    ]);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'checklist.km_corrigido',
        entidadeId: CK,
        dados: { de: 18_300, para: 18_420, fonte: 'ia' },
      }),
    );
  });

  it('fora da janela: 409 para o condutor; gestão ainda pode', async () => {
    const tarde = new Date(FEITO.getTime() + 3 * 60 * 60 * 1000);
    await expect(
      servico.corrigir(CK, { km: 18_400, fonte: 'condutor' }, condutor(PESSOAS.thiago), tarde),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      servico.corrigir(CK, { km: 18_400, fonte: 'condutor' }, DESENVOLVIMENTO, tarde),
    ).resolves.toMatchObject({ km: 18_400 });
  });

  it('outro condutor: 403; inexistente: 404; km menor que o anterior: 400', async () => {
    await expect(
      servico.corrigir(CK, { km: 18_400, fonte: 'ia' }, condutor(PESSOAS.maria), FEITO),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      servico.corrigir(CK, { km: 18_400, fonte: 'ia' }, condutor(null), FEITO),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      servico.corrigir(NAO_EXISTE, { km: 1, fonte: 'ia' }, DESENVOLVIMENTO, FEITO),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      servico.corrigir(CK, { km: 18_000, fonte: 'ia' }, condutor(PESSOAS.thiago), FEITO),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.correcoes).toEqual([]);
  });

  it('schema: km inteiro e fonte ia|condutor', () => {
    expect(corrigirKmSchema.safeParse({ km: 10.5, fonte: 'ia' }).success).toBe(false);
    expect(corrigirKmSchema.safeParse({ km: 10, fonte: 'outro' }).success).toBe(false);
  });
});
