import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { MultasDocumentosModule } from './multas-documentos.module';
import {
  MultasDocumentosRepositorio,
  MultasDocumentosRepositorioDrizzle,
} from './multas-documentos.repositorio';

describe('MultasDocumentosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(MultasDocumentosModule);
    expect(modulo.get(MultasDocumentosRepositorio)).toBeInstanceOf(
      MultasDocumentosRepositorioDrizzle,
    );
    await modulo.close();
  });
});
