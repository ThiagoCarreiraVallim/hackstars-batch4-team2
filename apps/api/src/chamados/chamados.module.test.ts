import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ChamadosModule } from './chamados.module';
import { ChamadosRepositorio, ChamadosRepositorioDrizzle } from './chamados.repositorio';
import { ChamadosService } from './chamados.service';

describe('ChamadosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(ChamadosModule);
    expect(modulo.get(ChamadosRepositorio)).toBeInstanceOf(ChamadosRepositorioDrizzle);
    expect(modulo.get(ChamadosService)).toBeInstanceOf(ChamadosService);
    await modulo.close();
  });
});
