import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { MetasService } from './metas.service';
import {
  definirMetaSchema,
  filtrosMetasSchema,
  filtrosResultadoSchema,
  type DefinirMeta,
  type FiltrosMetas,
  type FiltrosResultado,
} from './metas.schema';

@ApiTags('metas')
@ApiBearerAuth()
@Controller('metas')
export class MetasController {
  constructor(private readonly metas: MetasService) {}

  @Get()
  @ExigeEscopo('painel:ler')
  @ApiOperation({ summary: 'Metas por filial e departamento (F13), com o padrão do grupo' })
  @ApiConsultaZod(filtrosMetasSchema)
  listar(
    @Query(new ZodPipe(filtrosMetasSchema)) filtros: FiltrosMetas,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.metas.listar(filtros, usuario);
  }

  @Put()
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({
    summary: 'Define a meta de uma filial × departamento a partir de um mês (upsert, auditado)',
  })
  @ApiCorpoZod(definirMetaSchema)
  definir(
    @Body(new ZodPipe(definirMetaSchema)) dados: DefinirMeta,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.metas.definir(dados, usuario);
  }

  @Get('resultado')
  @ExigeEscopo('painel:ler')
  @ApiOperation({
    summary: 'Resultado mês a mês por filial × departamento em % da meta (100 % = meta)',
  })
  @ApiConsultaZod(filtrosResultadoSchema)
  resultado(
    @Query(new ZodPipe(filtrosResultadoSchema)) filtros: FiltrosResultado,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.metas.resultado(filtros, usuario);
  }
}
