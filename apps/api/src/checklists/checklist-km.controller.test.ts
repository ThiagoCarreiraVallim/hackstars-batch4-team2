import { Module } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ChecklistKmRepositorioFalso } from '../__fixtures__/checklist-km';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { ChecklistKmRepositorio } from './checklist-km.repositorio';
import { ChecklistsModule } from './checklists.module';

@Module({ imports: [ArmazenamentoModule, ChecklistsModule] })
class ModuloTeste {}

const GESTAO = 'Bearer jwt:gestor:gestao_frota';

describe('ChecklistKmController (HTTP)', () => {
  let t: AppModulo;
  const repo = new ChecklistKmRepositorioFalso();
  beforeAll(async () => {
    t = await criarAppModulo(ModuloTeste, [[ChecklistKmRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('PATCH /checklists/:id/km com escopo da gestão grava e audita', async () => {
    const r = await t
      .http()
      .patch(`/checklists/${repo.linha.id}/km`)
      .set('Authorization', GESTAO)
      .send({ km: 18_500, fonte: 'condutor' })
      .expect(200);
    expect(r.body).toEqual({ id: repo.linha.id, km: 18_500, fonte: 'condutor' });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'checklist.km_corrigido' }),
    );
  });

  it('token de serviço sem vínculo: 403; corpo inválido: 400', async () => {
    await t
      .http()
      .patch(`/checklists/${repo.linha.id}/km`)
      .set('Authorization', TOKEN_SERVICO)
      .send({ km: 18_500, fonte: 'ia' })
      .expect(403);
    await t
      .http()
      .patch(`/checklists/${repo.linha.id}/km`)
      .set('Authorization', GESTAO)
      .send({ km: 'x' })
      .expect(400);
  });
});
