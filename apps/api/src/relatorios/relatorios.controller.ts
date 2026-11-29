import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo } from '../auth/usuario-atual';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { filtrosRelatorioSchema, type FiltrosRelatorio } from './relatorios.schema';
import { RelatoriosService } from './relatorios.service';

@ApiTags('relatorios')
@ApiBearerAuth()
@ExigeEscopo('painel:ler')
@Controller('relatorios')
export class RelatoriosController {
  constructor(private readonly relatorios: RelatoriosService) {}

  @Get('gastos')
  @ApiOperation({
    summary: 'Gastos (combustível, manutenção e locação) com evolução no período. Dados fictícios.',
  })
  @ApiConsultaZod(filtrosRelatorioSchema)
  gastos(@Query(new ZodPipe(filtrosRelatorioSchema)) filtros: FiltrosRelatorio) {
    return this.relatorios.gastos(filtros);
  }

  @Get('filiais')
  @ApiOperation({
    summary: 'Comparativo por filial: gastos, R$/km, meta e checklist. Dados fictícios.',
  })
  @ApiConsultaZod(filtrosRelatorioSchema)
  filiais(@Query(new ZodPipe(filtrosRelatorioSchema)) filtros: FiltrosRelatorio) {
    return this.relatorios.filiais(filtros);
  }

  @Get('metas')
  @ApiOperation({
    summary:
      'Metas e resultados: gastos × meta, combustível, manutenção, custo por km e checklist em dia. Dados fictícios.',
  })
  @ApiConsultaZod(filtrosRelatorioSchema)
  metas(@Query(new ZodPipe(filtrosRelatorioSchema)) filtros: FiltrosRelatorio) {
    return this.relatorios.metas(filtros);
  }

  @Get('bloqueios')
  @ApiOperation({
    summary: 'Bloqueios de abastecimento no Prime (F04) e motivos. Dados fictícios.',
  })
  @ApiConsultaZod(filtrosRelatorioSchema)
  bloqueios(@Query(new ZodPipe(filtrosRelatorioSchema)) filtros: FiltrosRelatorio) {
    return this.relatorios.bloqueios(filtros);
  }
}
