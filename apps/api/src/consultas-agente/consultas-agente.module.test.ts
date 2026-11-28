import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { ConsultasAgenteModule } from './consultas-agente.module';
import {
  ConsultasAgenteRepositorio,
  ConsultasAgenteRepositorioDrizzle,
} from './consultas-agente.repositorio';
import { ConsultasAgenteService } from './consultas-agente.service';

describe('ConsultasAgenteModule', () => {
  it('liga o service ao repositório Drizzle', async () => {
    const modulo = await compilarModulo(ConsultasAgenteModule);
    expect(modulo.get(ConsultasAgenteRepositorio)).toBeInstanceOf(
      ConsultasAgenteRepositorioDrizzle,
    );
    expect(modulo.get(ConsultasAgenteService)).toBeInstanceOf(ConsultasAgenteService);
    await modulo.close();
  });
});
