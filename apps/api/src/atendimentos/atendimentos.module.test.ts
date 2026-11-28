import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AtendimentosModule } from './atendimentos.module';
import {
  AtendimentosRepositorio,
  AtendimentosRepositorioDrizzle,
} from './atendimentos.repositorio';
import { AtendimentosService } from './atendimentos.service';

describe('AtendimentosModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(AtendimentosModule);
    expect(modulo.get(AtendimentosRepositorio)).toBeInstanceOf(AtendimentosRepositorioDrizzle);
    expect(modulo.get(AtendimentosService)).toBeInstanceOf(AtendimentosService);
    await modulo.close();
  });
});
