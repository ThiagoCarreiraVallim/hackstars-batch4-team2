import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { RelatoriosModule } from './relatorios.module';
import { RelatoriosService } from './relatorios.service';

describe('RelatoriosModule', () => {
  it('expõe o service', async () => {
    const modulo = await compilarModulo(RelatoriosModule);
    expect(modulo.get(RelatoriosService)).toBeInstanceOf(RelatoriosService);
    await modulo.close();
  });
});
