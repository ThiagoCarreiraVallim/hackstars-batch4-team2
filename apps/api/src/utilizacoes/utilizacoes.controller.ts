import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { Idempotente } from '../comum/idempotencia.interceptor';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { UtilizacoesService } from './utilizacoes.service';
import {
  criarUtilizacaoSchema,
  filtrosPossesSchema,
  filtrosUtilizacoesSchema,
  passagemRespostaSchema,
  passagemSchema,
  posseListadaSchema,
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
      'Retorno encerra a posse e liga à saída. O km vira registro de km. Pela sessão: ' +
      'veículo na área dela (C4, 404) e só o próprio uso, salvo veiculos:editar (403).',
  })
  @ApiCorpoZod(criarUtilizacaoSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(utilizacaoRegistradaSchema, 'output') })
  registrar(
    @Body(new ZodPipe(criarUtilizacaoSchema)) dados: CriarUtilizacao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.utilizacoes.registrar(dados, usuario);
  }
}

@ApiTags('utilizacoes')
@ApiBearerAuth()
@Controller('posses')
export class PossesController {
  constructor(private readonly utilizacoes: UtilizacoesService) {}

  @Get()
  @ApiOperation({
    summary: 'Períodos de posse (quem estava com o veículo)',
    description: 'C4: só os veículos da área da sessão. Traz o nome de quem estava com o veículo.',
  })
  @ApiConsultaZod(filtrosPossesSchema)
  @ApiOkResponse({
    schema: { type: 'array', items: esquemaOpenApi(posseListadaSchema, 'output') },
  })
  listar(
    @Query(new ZodPipe(filtrosPossesSchema)) filtros: FiltrosPosses,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.utilizacoes.posses(filtros, escopoDaSessao(usuario));
  }

  @Post('passagem')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Passa o veículo a outro condutor (encerra a posse atual)',
    description:
      'Quem recebe precisa de cadastro ativo e CNH não vencida (422). C4: veículo e quem ' +
      'recebe na área da sessão (404). Condutor só passa o veículo que está com ele e ' +
      '`fixo=true` exige veiculos:editar (403).',
  })
  @ApiCorpoZod(passagemSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(passagemRespostaSchema, 'output') })
  passar(@Body(new ZodPipe(passagemSchema)) dados: Passagem, @UsuarioAtual() usuario: Autenticado) {
    return this.utilizacoes.passar(dados, usuario);
  }
}
