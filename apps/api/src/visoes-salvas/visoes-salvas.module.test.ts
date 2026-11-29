import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { VisoesSalvasModule } from './visoes-salvas.module';
import {
  VisoesSalvasRepositorio,
  VisoesSalvasRepositorioDrizzle,
} from './visoes-salvas.repositorio';
import { VisoesSalvasService } from './visoes-salvas.service';

describe('VisoesSalvasModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(VisoesSalvasModule);
    expect(modulo.get(VisoesSalvasRepositorio)).toBeInstanceOf(VisoesSalvasRepositorioDrizzle);
    expect(modulo.get(VisoesSalvasService)).toBeInstanceOf(VisoesSalvasService);
    await modulo.close();
  });
});
