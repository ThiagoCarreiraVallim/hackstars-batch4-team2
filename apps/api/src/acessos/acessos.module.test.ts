import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AcessosModule } from './acessos.module';
import { AcessosService } from './acessos.service';

describe('AcessosModule', () => {
  it('resolve o service com o repositório Drizzle e o Logto do AuthModule', async () => {
    const modulo = await compilarModulo(AcessosModule);
    expect(modulo.get(AcessosService)).toBeInstanceOf(AcessosService);
  });
});
