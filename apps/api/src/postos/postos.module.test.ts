import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { PostosModule } from './postos.module';
import { PostosRepositorio, PostosRepositorioDrizzle } from './postos.repositorio';

describe('PostosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(PostosModule);
    expect(modulo.get(PostosRepositorio)).toBeInstanceOf(PostosRepositorioDrizzle);
    await modulo.close();
  });
});
