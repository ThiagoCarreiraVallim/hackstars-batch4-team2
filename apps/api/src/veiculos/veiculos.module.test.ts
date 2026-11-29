import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { CrlvService } from './crlv.service';
import { FichaVeiculoRepositorio, FichaVeiculoRepositorioDrizzle } from './ficha.repositorio';
import { FichaVeiculoService } from './ficha.service';
import { VeiculosModule } from './veiculos.module';
import { VeiculosRepositorio, VeiculosRepositorioDrizzle } from './veiculos.repositorio';
import { VeiculosService } from './veiculos.service';

describe('VeiculosModule', () => {
  it('liga os services aos repositórios Drizzle (com o storage global)', async () => {
    const modulo = await compilarModulo(VeiculosModule);
    expect(modulo.get(VeiculosRepositorio)).toBeInstanceOf(VeiculosRepositorioDrizzle);
    expect(modulo.get(VeiculosService)).toBeInstanceOf(VeiculosService);
    expect(modulo.get(FichaVeiculoRepositorio)).toBeInstanceOf(FichaVeiculoRepositorioDrizzle);
    expect(modulo.get(FichaVeiculoService)).toBeInstanceOf(FichaVeiculoService);
    expect(modulo.get(CrlvService)).toBeInstanceOf(CrlvService);
    await modulo.close();
  });
});
