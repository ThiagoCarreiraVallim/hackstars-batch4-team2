import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AntesDepoisModule } from './antes-depois.module';
import { AntesDepoisRepositorio, AntesDepoisRepositorioDrizzle } from './antes-depois.repositorio';

describe('AntesDepoisModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(AntesDepoisModule);
    expect(modulo.get(AntesDepoisRepositorio)).toBeInstanceOf(AntesDepoisRepositorioDrizzle);
    await modulo.close();
  });
});
