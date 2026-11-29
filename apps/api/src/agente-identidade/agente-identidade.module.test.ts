import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AgenteIdentidadeModule } from './agente-identidade.module';
import {
  AgenteIdentidadeRepositorio,
  AgenteIdentidadeRepositorioDrizzle,
} from './agente-identidade.repositorio';
import { AgenteIdentidadeService } from './agente-identidade.service';

describe('AgenteIdentidadeModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(AgenteIdentidadeModule);
    expect(modulo.get(AgenteIdentidadeRepositorio)).toBeInstanceOf(
      AgenteIdentidadeRepositorioDrizzle,
    );
    expect(modulo.get(AgenteIdentidadeService)).toBeInstanceOf(AgenteIdentidadeService);
    await modulo.close();
  });
});
