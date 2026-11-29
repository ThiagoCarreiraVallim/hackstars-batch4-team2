import { describe, expect, it } from 'vitest';
import { departamentoCodigoSchema } from '../schemas';
import {
  codigoLivreDepartamento,
  normalizarNomeDepartamento,
  slugDepartamento,
} from './departamento';

describe('slugDepartamento', () => {
  it('tira acento, troca separadores por _ e cabe no código', () => {
    expect(slugDepartamento('Locação')).toBe('locacao');
    expect(slugDepartamento('  Locação de Máquinas / Peças ')).toBe('locacao_de_maquinas_pecas');
    expect(slugDepartamento('Serviços')).toBe('servicos');
    const longo = slugDepartamento('a'.repeat(80));
    expect(longo.length).toBeLessThanOrEqual(46);
    expect(departamentoCodigoSchema.safeParse(`${longo}_99`).success).toBe(true);
  });

  it('nome sem letra nem número vira "departamento"', () => {
    expect(slugDepartamento('!!!')).toBe('departamento');
  });
});

describe('codigoLivreDepartamento', () => {
  it('usa a base ou o próximo sufixo livre', () => {
    expect(codigoLivreDepartamento('locacao', [])).toBe('locacao');
    expect(codigoLivreDepartamento('locacao', ['locacao'])).toBe('locacao_2');
    expect(codigoLivreDepartamento('locacao', ['locacao', 'locacao_2'])).toBe('locacao_3');
  });
});

describe('normalizarNomeDepartamento', () => {
  it('trim e espaços simples', () => {
    expect(normalizarNomeDepartamento('  Locação   de  máquinas ')).toBe('Locação de máquinas');
  });
});
