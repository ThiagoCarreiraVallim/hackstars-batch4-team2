import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { Idempotente } from '../comum/idempotencia.interceptor';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { UtilizacoesService } from './utilizacoes.service';
import {
  criarUtilizacaoSchema,
  filtrosPossesSchema,
  filtrosUtilizacoesSchema,
  passagemRespostaSchema,
  passagemSchema,
  posseRespostaSchema,
  utilizacaoRegistradaSchema,
  utilizacaoRespostaSchema,
  type CriarUtilizacao,
  type FiltrosPosses,
  type FiltrosUtilizacoes,
  type Passagem,
} from './utilizacoes.schema';

@ApiTags('utilizacoes')
@ApiBearerAuth()
@Controller('utilizacoes')
export class UtilizacoesController {
  constructor(private readonly utilizacoes: UtilizacoesService) {}

  @Get()
  @ApiOperation({ summary: 'Saídas e retornos (mais recentes primeiro)' })
  @ApiConsultaZod(filtrosUtilizacoesSchema)
  @ApiOkResponse({
    schema: { type: 'array', items: esquemaOpenApi(utilizacaoRespostaSchema, 'output') },
  })
  listar(@Query(new ZodPipe(filtrosUtilizacoesSchema)) filtros: FiltrosUtilizacoes) {
    return this.utilizacoes.listar(filtros);
  }

  @Post()
  @Idempotente()
  @ApiOperation({
    summary: '"Peguei" (saída) ou "devolvi" (retorno)',
    description:
      'Saída exige itinerário e finalidade; abre a posse do condutor (encerra a de outro). ' +
      'Retorno encerra a posse e liga à saída. O km vira registro de km.',
  })
  @ApiCorpoZod(criarUtilizacaoSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(utilizacaoRegistradaSchema, 'output') })
  registrar(
    @Body(new ZodPipe(criarUtilizacaoSchema)) dados: CriarUtilizacao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.utilizacoes.registrar(dados, atorId(usuario));
  }
}

@ApiTags('utilizacoes')
@ApiBearerAuth()
@Controller('posses')
export class PossesController {
  constructor(private readonly utilizacoes: UtilizacoesService) {}

  @Get()
  @ApiOperation({ summary: 'Períodos de posse (quem estava com o veículo)' })
  @ApiConsultaZod(filtrosPossesSchema)
  @ApiOkResponse({
    schema: { type: 'array', items: esquemaOpenApi(posseRespostaSchema, 'output') },
  })
  listar(@Query(new ZodPipe(filtrosPossesSchema)) filtros: FiltrosPosses) {
    return this.utilizacoes.posses(filtros);
  }

  @Post('passagem')
  @HttpCode(200)
  @ApiOperation({ summary: 'Passa o veículo a outro condutor (encerra a posse atual)' })
  @ApiCorpoZod(passagemSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(passagemRespostaSchema, 'output') })
  passar(@Body(new ZodPipe(passagemSchema)) dados: Passagem, @UsuarioAtual() usuario: Autenticado) {
    return this.utilizacoes.passar(dados, atorId(usuario));
  }
}
