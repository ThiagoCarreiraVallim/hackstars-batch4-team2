import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import {
  filtrosBloqueiosSchema,
  filtrosGastosSchema,
  filtrosPeriodoSchema,
  type FiltrosBloqueios,
  type FiltrosGastos,
  type FiltrosPeriodo,
} from './indicadores.schema';
import { IndicadoresService } from './indicadores.service';

@ApiTags('indicadores')
@ApiBearerAuth()
@ExigeEscopo('painel:ler')
@Controller('indicadores')
export class IndicadoresController {
  constructor(private readonly indicadores: IndicadoresService) {}

  @Get('gastos')
  @ApiOperation({
    summary:
      'C3: gastos agregados (combustível do Prime, manutenção e locação do orçamento realizado) pelas dimensões de `agrupar`',
  })
  @ApiConsultaZod(filtrosGastosSchema)
  gastos(
    @Query(new ZodPipe(filtrosGastosSchema)) filtros: FiltrosGastos,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.indicadores.gastos(filtros, usuario);
  }

  @Get('bloqueios')
  @ApiOperation({
    summary: 'C3: tentativas de abastecimento recusadas, agregadas pelas dimensões de `agrupar`',
  })
  @ApiConsultaZod(filtrosBloqueiosSchema)
  bloqueios(
    @Query(new ZodPipe(filtrosBloqueiosSchema)) filtros: FiltrosBloqueios,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.indicadores.bloqueios(filtros, usuario);
  }

  @Get('empresas')
  @ApiOperation({
    summary:
      'Base por empresa: veículos (ativos, próprios, locados), condutores, abastecimentos, bloqueios e gasto de combustível no período',
  })
  @ApiConsultaZod(filtrosPeriodoSchema)
  empresas(
    @Query(new ZodPipe(filtrosPeriodoSchema)) filtros: FiltrosPeriodo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.indicadores.empresas(filtros, usuario);
  }

  @Get('opcoes')
  @ApiOperation({ summary: 'Empresas, filiais e departamentos para os filtros do painel' })
  opcoes(@UsuarioAtual() usuario: Autenticado) {
    return this.indicadores.opcoes(usuario);
  }
}
