import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ChecklistVersoesModule } from './checklist-versoes.module';
import {
  ChecklistVersoesRepositorio,
  ChecklistVersoesRepositorioDrizzle,
} from './checklist-versoes.repositorio';
import { ChecklistVersoesService } from './checklist-versoes.service';

describe('ChecklistVersoesModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(ChecklistVersoesModule);
    expect(modulo.get(ChecklistVersoesRepositorio)).toBeInstanceOf(
      ChecklistVersoesRepositorioDrizzle,
    );
    expect(modulo.get(ChecklistVersoesService)).toBeInstanceOf(ChecklistVersoesService);
    await modulo.close();
  });
});
