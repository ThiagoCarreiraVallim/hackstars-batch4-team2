import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { respostaLista } from '../comum/respostas';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { AbastecimentosService } from './abastecimentos.service';
import {
  abastecimentoRespostaSchema,
  consumoRespostaSchema,
  filtrosAbastecimentosSchema,
  filtrosConsumoSchema,
  type FiltrosAbastecimentos,
  type FiltrosConsumo,
} from './abastecimentos.schema';

@ApiTags('abastecimentos')
@ApiBearerAuth()
@Controller('abastecimentos')
export class AbastecimentosController {
  constructor(private readonly abastecimentos: AbastecimentosService) {}

  @Get()
  @ApiOperation({
    summary: 'Transações do Prime (filtros por veículo, condutor, período, status, bloqueio)',
  })
  @ApiConsultaZod(filtrosAbastecimentosSchema)
  @ApiOkResponse(respostaLista(abastecimentoRespostaSchema))
  listar(@Query(new ZodPipe(filtrosAbastecimentosSchema)) filtros: FiltrosAbastecimentos) {
    return this.abastecimentos.listar(filtros);
  }

  @Get('consumo')
  @ApiOperation({ summary: 'Consumo km/l e custo por km por veículo no período (F06/F14)' })
  @ApiConsultaZod(filtrosConsumoSchema)
  @ApiOkResponse(respostaLista(consumoRespostaSchema))
  consumo(@Query(new ZodPipe(filtrosConsumoSchema)) filtros: FiltrosConsumo) {
    return this.abastecimentos.consumo(filtros);
  }
}
