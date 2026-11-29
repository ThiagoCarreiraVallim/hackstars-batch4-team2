import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { DiretoriaModule } from './diretoria.module';
import { DiretoriaService } from './diretoria.service';

describe('DiretoriaModule', () => {
  it('monta o service com metas e Nota da Frota', async () => {
    const modulo = await compilarModulo(DiretoriaModule);
    expect(modulo.get(DiretoriaService)).toBeInstanceOf(DiretoriaService);
    await modulo.close();
  });
});
