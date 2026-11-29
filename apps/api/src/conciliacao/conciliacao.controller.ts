import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { ConciliacaoService } from './conciliacao.service';
import {
  aprovarConciliacaoSchema,
  filtrosConciliacaoSchema,
  type AprovarConciliacao,
  type FiltrosConciliacao,
} from './conciliacao.schema';

@ApiTags('conciliacao')
@ApiBearerAuth()
@Controller('conciliacao')
export class ConciliacaoController {
  constructor(private readonly conciliacao: ConciliacaoService) {}

  @Get()
  @ExigeEscopo('painel:ler')
  @ApiOperation({
    summary:
      'F06: km abastecido (Prime) × rastreado (Mobi7/SigaSul) × faturado (OS) por veículo no mês, na área da sessão (C4)',
  })
  @ApiConsultaZod(filtrosConciliacaoSchema)
  listar(
    @Query(new ZodPipe(filtrosConciliacaoSchema)) filtros: FiltrosConciliacao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.conciliacao.listar(filtros, usuario);
  }

  @Post('aprovacoes')
  @HttpCode(200)
  @ExigeEscopo('fechamento:gerar')
  @ApiOperation({
    summary: 'Aprova o desvio de km de um veículo no mês, com justificativa (R10, auditado)',
  })
  @ApiCorpoZod(aprovarConciliacaoSchema)
  aprovar(
    @Body(new ZodPipe(aprovarConciliacaoSchema)) dados: AprovarConciliacao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.conciliacao.aprovar(dados, usuario);
  }
}
