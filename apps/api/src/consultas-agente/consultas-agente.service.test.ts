import { describe, expect, it } from 'vitest';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { ConsultasAgenteRepositorioFalso } from '../__fixtures__/consultas';
import { ConsultasAgenteService } from './consultas-agente.service';
import {
  filtrosAbastecimentosVeiculoSchema,
  filtrosMultasSchema,
  filtrosRevisoesVeiculoSchema,
} from './consultas-agente.schema';

describe('ConsultasAgenteService', () => {
  const servico = new ConsultasAgenteService(new ConsultasAgenteRepositorioFalso());

  it('repassa filtros ao repositório', async () => {
    expect(
      await servico.abastecimentos(VEICULOS.polo, filtrosAbastecimentosVeiculoSchema.parse({})),
    ).toHaveLength(1);
    expect(
      await servico.revisoes(
        VEICULOS.polo,
        filtrosRevisoesVeiculoSchema.parse({ pendentes: 'true' }),
      ),
    ).toHaveLength(1);
    expect(
      await servico.multas(filtrosMultasSchema.parse({ condutorId: PESSOAS.joao })),
    ).toHaveLength(1);
    expect(await servico.multas(filtrosMultasSchema.parse({ condutorId: PESSOAS.thiago }))).toEqual(
      [],
    );
  });

  it('filtros: datas AAAA-MM-DD e pendentes booleano', () => {
    expect(() => filtrosAbastecimentosVeiculoSchema.parse({ desde: '28/11/2026' })).toThrow();
    expect(filtrosRevisoesVeiculoSchema.parse({ pendentes: 'false' }).pendentes).toBe(false);
  });
});
