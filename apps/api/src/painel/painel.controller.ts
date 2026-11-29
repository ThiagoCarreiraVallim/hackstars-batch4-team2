import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { PainelService } from './painel.service';
import {
  filtrosNotaSchema,
  filtrosPainelSchema,
  type FiltrosNota,
  type FiltrosPainel,
} from './painel.schema';

@ApiTags('painel')
@ApiBearerAuth()
@Controller('painel')
export class PainelController {
  constructor(private readonly painel: PainelService) {}

  @Get()
  @ApiOperation({
    summary:
      'Painel (F11): visão operacional (exceções do dia), estratégica (consumo, custo, orçado × realizado) ou diretoria (agregados e Nota da Frota)',
  })
  @ApiConsultaZod(filtrosPainelSchema)
  obter(
    @Query(new ZodPipe(filtrosPainelSchema)) filtros: FiltrosPainel,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.painel.painel(filtros, escopoDaSessao(usuario));
  }

  @Get('nota-frota')
  @ApiOperation({
    summary: 'Nota da Frota (0 a 100) por filial e seus quatro componentes, pesos configuráveis',
  })
  @ApiConsultaZod(filtrosNotaSchema)
  notaFrota(
    @Query(new ZodPipe(filtrosNotaSchema)) filtros: FiltrosNota,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.painel.notaFrota(filtros, escopoDaSessao(usuario));
  }
}
