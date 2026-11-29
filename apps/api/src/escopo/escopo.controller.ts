import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { EscopoService } from './escopo.service';
import {
  definirSetoresSchema,
  filtrosGestoresSchema,
  gestorFilialSchema,
  logtoIdSchema,
  meEscopoSchema,
  setorSchema,
  type DefinirSetores,
  type FiltrosGestores,
} from './escopo.schema';

const logtoIdPipe = new ZodPipe(logtoIdSchema);

/** C4: setores dos gestores de filial e o escopo da sessão. */
@ApiTags('escopo')
@ApiBearerAuth()
@Controller()
export class EscopoController {
  constructor(private readonly escopo: EscopoService) {}

  @Get('gestores-filial')
  @ApiOperation({ summary: 'Gestores de filial com os setores que acompanham' })
  @ApiConsultaZod(filtrosGestoresSchema)
  @ApiOkResponse(respostaLista(gestorFilialSchema))
  gestores(
    @Query(new ZodPipe(filtrosGestoresSchema)) filtros: FiltrosGestores,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.escopo.gestoresFilial(filtros.filialId, usuario);
  }

  @Get('usuarios/:logtoId/departamentos')
  @ApiOperation({ summary: 'Setores que o gestor de filial acompanha' })
  @ApiOkResponse(respostaLista(setorSchema))
  setores(@Param('logtoId', logtoIdPipe) logtoId: string, @UsuarioAtual() usuario: Autenticado) {
    return this.escopo.setores(logtoId, usuario);
  }

  @Put('usuarios/:logtoId/departamentos')
  @ApiOperation({ summary: 'Define os setores do gestor de filial (1 a 20, ativos)' })
  @ApiCorpoZod(definirSetoresSchema)
  @ApiOkResponse(respostaLista(setorSchema))
  definir(
    @Param('logtoId', logtoIdPipe) logtoId: string,
    @Body(new ZodPipe(definirSetoresSchema)) corpo: DefinirSetores,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.escopo.definirSetores(logtoId, corpo.departamentoIds, usuario);
  }

  @Get('me/escopo')
  @ApiOperation({ summary: 'Área de dados da sessão (null = sem restrição) e opções do filtro' })
  @ApiOkResponse(respostaUm(meEscopoSchema))
  meu(@UsuarioAtual() usuario: Autenticado) {
    return this.escopo.meuEscopo(usuario);
  }
}
