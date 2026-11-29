// Setores do gestor de filial e o escopo da sessão (C4). Controller fino: a permissão
// (`veiculos:editar` ou `usuarios:gerir`) é conferida no service com `can()`.
import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { respostaLista as lista, respostaUm as um } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { EscopoService } from './escopo.service';
import {
  definirSetoresSchema,
  filtrosGestoresSchema,
  gestorFilialRespostaSchema,
  logtoIdSchema,
  meEscopoRespostaSchema,
  setorRespostaSchema,
  type DefinirSetores,
  type FiltrosGestores,
} from './escopo.schema';

const logtoIdPipe = new ZodPipe(logtoIdSchema);

@ApiTags('escopo')
@ApiBearerAuth()
@Controller()
export class EscopoController {
  constructor(private readonly escopo: EscopoService) {}

  @Get('gestores-filial')
  @ApiOperation({ summary: 'Gestores de filial com a filial e os setores que acompanham' })
  @ApiConsultaZod(filtrosGestoresSchema)
  @ApiOkResponse(lista(gestorFilialRespostaSchema))
  gestores(
    @Query(new ZodPipe(filtrosGestoresSchema)) filtros: FiltrosGestores,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.escopo.gestoresFilial(filtros, usuario);
  }

  @Get('usuarios/:logtoId/departamentos')
  @ApiOperation({ summary: 'Setores que o usuário (id do Logto) acompanha' })
  @ApiOkResponse(lista(setorRespostaSchema))
  setores(@Param('logtoId', logtoIdPipe) logtoId: string, @UsuarioAtual() usuario: Autenticado) {
    return this.escopo.setoresDoUsuario(logtoId, usuario);
  }

  @Put('usuarios/:logtoId/departamentos')
  @ApiOperation({ summary: 'Define os setores do gestor de filial (substitui o conjunto)' })
  @ApiCorpoZod(definirSetoresSchema)
  @ApiOkResponse(lista(setorRespostaSchema))
  definirSetores(
    @Param('logtoId', logtoIdPipe) logtoId: string,
    @Body(new ZodPipe(definirSetoresSchema)) dados: DefinirSetores,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.escopo.definirSetores(logtoId, dados.departamentoIds, usuario);
  }

  @Get('me/escopo')
  @ApiOperation({ summary: 'Escopo de dados da sessão e as opções para os filtros (null = tudo)' })
  @ApiOkResponse(um(meEscopoRespostaSchema))
  meuEscopo(@UsuarioAtual() usuario: Autenticado) {
    return this.escopo.meuEscopo(usuario);
  }
}
