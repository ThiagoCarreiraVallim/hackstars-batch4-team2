import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { FechamentosService } from './fechamentos.service';
import {
  fecharSchema,
  filtrosFechamentoSchema,
  reabrirSchema,
  type Fechar,
  type FiltrosFechamento,
  type Reabrir,
} from './fechamentos.schema';

@ApiTags('fechamentos')
@ApiBearerAuth()
@Controller('fechamentos')
export class FechamentosController {
  constructor(private readonly fechamentos: FechamentosService) {}

  @Get()
  @ExigeEscopo('fechamento:gerar', 'fechamento:aprovar')
  @ApiOperation({
    summary:
      'F05: fechamento do mês por filial (Prime, faturas das locadoras, notas do financeiro local) e pendências',
  })
  @ApiConsultaZod(filtrosFechamentoSchema)
  listar(
    @Query(new ZodPipe(filtrosFechamentoSchema)) filtros: FiltrosFechamento,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.fechamentos.listar(filtros, usuario);
  }

  @Post('fechar')
  @HttpCode(200)
  @ExigeEscopo('fechamento:gerar')
  @ApiOperation({
    summary: 'Fecha o mês da filial: congela os totais e grava o SHA-256 do pacote (auditado)',
  })
  @ApiCorpoZod(fecharSchema)
  fechar(@Body(new ZodPipe(fecharSchema)) dados: Fechar, @UsuarioAtual() usuario: Autenticado) {
    return this.fechamentos.fechar(dados, usuario);
  }

  @Post('reabrir')
  @HttpCode(200)
  @ExigeEscopo('fechamento:aprovar')
  @ApiOperation({ summary: 'Reabre o mês fechado da filial, com motivo (auditado)' })
  @ApiCorpoZod(reabrirSchema)
  reabrir(@Body(new ZodPipe(reabrirSchema)) dados: Reabrir, @UsuarioAtual() usuario: Autenticado) {
    return this.fechamentos.reabrir(dados, usuario);
  }
}
