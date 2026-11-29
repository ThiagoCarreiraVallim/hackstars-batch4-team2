import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { DiretoriaService } from './diretoria.service';
import { filtrosDiretoriaSchema, type FiltrosDiretoria } from './diretoria.schema';

@ApiTags('diretoria')
@ApiBearerAuth()
@Controller('diretoria')
export class DiretoriaController {
  constructor(private readonly diretoria: DiretoriaService) {}

  @Get('resumo')
  @ExigeEscopo('painel:ler')
  @ApiOperation({
    summary:
      'Resumo da diretoria (F13): gasto, relação com a meta, nota média, melhores e piores filiais',
  })
  @ApiConsultaZod(filtrosDiretoriaSchema)
  resumo(
    @Query(new ZodPipe(filtrosDiretoriaSchema)) filtros: FiltrosDiretoria,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.diretoria.resumo(filtros, usuario);
  }

  @Get('ranking')
  @ExigeEscopo('painel:ler')
  @ApiOperation({ summary: 'Todas as filiais da melhor para a pior Nota da Frota' })
  @ApiConsultaZod(filtrosDiretoriaSchema)
  ranking(
    @Query(new ZodPipe(filtrosDiretoriaSchema)) filtros: FiltrosDiretoria,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.diretoria.ranking(filtros, usuario);
  }
}
