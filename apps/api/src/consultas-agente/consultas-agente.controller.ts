// Sub-rotas de /veiculos/:veiculoId e GET /multas usadas pelo agente. Ficam aqui (e não no
// controller de veículos) para cada módulo ter dono único.
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { idPipe } from '../comum/id-pipe';
import { ApiConsultaZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { ConsultasAgenteService } from './consultas-agente.service';
import {
  abastecimentoRespostaSchema,
  filtrosAbastecimentosVeiculoSchema,
  filtrosMultasSchema,
  filtrosRevisoesVeiculoSchema,
  multaRespostaSchema,
  revisaoRespostaSchema,
  type FiltrosAbastecimentosVeiculo,
  type FiltrosMultas,
  type FiltrosRevisoesVeiculo,
} from './consultas-agente.schema';

const lista = (schema: Parameters<typeof esquemaOpenApi>[0]) => ({
  schema: { type: 'array' as const, items: esquemaOpenApi(schema, 'output') },
});

@ApiTags('veiculos')
@ApiBearerAuth()
@Controller('veiculos/:veiculoId')
export class HistoricoVeiculoController {
  constructor(private readonly consultas: ConsultasAgenteService) {}

  @Get('abastecimentos')
  @ApiOperation({ summary: 'Abastecimentos do veículo (inclui recusados pelo Prime)' })
  @ApiConsultaZod(filtrosAbastecimentosVeiculoSchema)
  @ApiOkResponse(lista(abastecimentoRespostaSchema))
  abastecimentos(
    @Param('veiculoId', idPipe) veiculoId: string,
    @Query(new ZodPipe(filtrosAbastecimentosVeiculoSchema)) filtros: FiltrosAbastecimentosVeiculo,
  ) {
    return this.consultas.abastecimentos(veiculoId, filtros);
  }

  @Get('revisoes')
  @ApiOperation({ summary: 'Revisões programadas do veículo (por km ou data)' })
  @ApiConsultaZod(filtrosRevisoesVeiculoSchema)
  @ApiOkResponse(lista(revisaoRespostaSchema))
  revisoes(
    @Param('veiculoId', idPipe) veiculoId: string,
    @Query(new ZodPipe(filtrosRevisoesVeiculoSchema)) filtros: FiltrosRevisoesVeiculo,
  ) {
    return this.consultas.revisoes(veiculoId, filtros);
  }
}

@ApiTags('multas')
@ApiBearerAuth()
@Controller('multas')
export class MultasConsultaController {
  constructor(private readonly consultas: ConsultasAgenteService) {}

  @Get()
  @ApiOperation({ summary: 'Multas por veículo, condutor ou status' })
  @ApiConsultaZod(filtrosMultasSchema)
  @ApiOkResponse(lista(multaRespostaSchema))
  listar(@Query(new ZodPipe(filtrosMultasSchema)) filtros: FiltrosMultas) {
    return this.consultas.multas(filtros);
  }
}
