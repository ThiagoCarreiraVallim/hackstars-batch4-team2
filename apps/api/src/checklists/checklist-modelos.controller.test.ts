import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ChecklistModelosRepositorioFalso } from '../__fixtures__/checklist-modelos';
import { TOKEN_SERVICO, criarAppModulo, type AppModulo } from '../__fixtures__/modulo';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { ChecklistModelosRepositorio } from './checklist-modelos.repositorio';
import { ChecklistsModule } from './checklists.module';
import { Module } from '@nestjs/common';

@Module({ imports: [ArmazenamentoModule, ChecklistsModule] })
class ModuloTeste {}

describe('ChecklistModelosController (HTTP)', () => {
  let t: AppModulo;
  const repo = new ChecklistModelosRepositorioFalso();
  beforeAll(async () => {
    t = await criarAppModulo(ModuloTeste, [[ChecklistModelosRepositorio, repo]]);
  });
  afterAll(() => t.fechar());

  it('GET /checklist-modelos/vigente em snake_case', async () => {
    const r = await t
      .http()
      .get('/checklist-modelos/vigente')
      .set('Authorization', TOKEN_SERVICO)
      .expect(200);
    expect(r.body.fotos[0]).toMatchObject({ posicao: 'frente', ordem: 1 });
    expect(r.body.perguntas).toContainEqual({
      codigo: 'pneus_bom_estado',
      rotulo: 'Pneus em bom estado?',
      problema_quando: 'nao',
      abre_chamado: true,
      categoria_chamado: 'Pneu',
    });
    expect(r.body.itens[0]).toEqual({
      codigo: 'farol_esquerdo',
      rotulo: 'Farol esquerdo',
      bloco: 'Luzes e sinais',
    });
  });

  it('sem modelo ativo: 404', async () => {
    repo.modelo = null;
    await t
      .http()
      .get('/checklist-modelos/vigente')
      .set('Authorization', TOKEN_SERVICO)
      .expect(404);
  });
});
