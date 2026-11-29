import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { Idempotente } from '../comum/idempotencia.interceptor';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { ChamadosService } from './chamados.service';
import {
  chamadoRespostaSchema,
  criarChamadoSchema,
  filtrosChamadosSchema,
  type CriarChamado,
  type FiltrosChamados,
} from './chamados.schema';

const chamadoDoc = esquemaOpenApi(chamadoRespostaSchema, 'output');

@ApiTags('chamados')
@ApiBearerAuth()
@Controller('chamados')
export class ChamadosController {
  constructor(private readonly chamados: ChamadosService) {}

  @Get()
  @ApiOperation({ summary: 'Chamados por veículo, quem abriu, status ou OS' })
  @ApiConsultaZod(filtrosChamadosSchema)
  @ApiOkResponse({ schema: { type: 'array', items: chamadoDoc } })
  listar(@Query(new ZodPipe(filtrosChamadosSchema)) filtros: FiltrosChamados) {
    return this.chamados.listar(filtros);
  }

  @Post()
  @Idempotente()
  @ApiOperation({
    summary: 'Abre chamado (foto em base64, com SHA-256 conferido; obrigatória se origem=whatsapp)',
  })
  @ApiCorpoZod(criarChamadoSchema)
  @ApiOkResponse({ schema: chamadoDoc })
  abrir(
    @Body(new ZodPipe(criarChamadoSchema)) dados: CriarChamado,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.chamados.abrir(dados, atorId(usuario));
  }
}
