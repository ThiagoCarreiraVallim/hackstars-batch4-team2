import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ChecklistsModule } from './checklists.module';
import { ChecklistsRepositorio, ChecklistsRepositorioDrizzle } from './checklists.repositorio';
import { ChecklistsService } from './checklists.service';
import { PRIME } from './prime';

describe('ChecklistsModule', () => {
  it('liga o service ao repositório Drizzle; sem PRIME_API_URL o Prime fica null', async () => {
    const modulo = await compilarModulo(ChecklistsModule);
    expect(modulo.get(ChecklistsRepositorio)).toBeInstanceOf(ChecklistsRepositorioDrizzle);
    expect(modulo.get(ChecklistsService)).toBeInstanceOf(ChecklistsService);
    expect(modulo.get(PRIME)).toBeNull();
    await modulo.close();
  });
});
