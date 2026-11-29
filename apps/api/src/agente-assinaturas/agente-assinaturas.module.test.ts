import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AgenteAssinaturasModule } from './agente-assinaturas.module';
import {
  AgenteAssinaturasRepositorio,
  AgenteAssinaturasRepositorioDrizzle,
} from './agente-assinaturas.repositorio';
import { AgenteAssinaturasService } from './agente-assinaturas.service';
import { ResumosAgendadosService } from './resumos-agendados.service';

describe('AgenteAssinaturasModule', () => {
  it('liga os services ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(AgenteAssinaturasModule);
    expect(modulo.get(AgenteAssinaturasRepositorio)).toBeInstanceOf(
      AgenteAssinaturasRepositorioDrizzle,
    );
    expect(modulo.get(AgenteAssinaturasService)).toBeInstanceOf(AgenteAssinaturasService);
    expect(modulo.get(ResumosAgendadosService)).toBeInstanceOf(ResumosAgendadosService);
    await modulo.close();
  });
});
