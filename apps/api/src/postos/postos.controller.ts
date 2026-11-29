import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { PostosService } from './postos.service';
import {
  corrigirPostoSchema,
  filtrosPostosSchema,
  postoRespostaSchema,
  type CorrigirPosto,
  type FiltrosPostos,
} from './postos.schema';

@ApiTags('postos')
@ApiBearerAuth()
@Controller('postos')
export class PostosController {
  constructor(private readonly postos: PostosService) {}

  @Get()
  @ApiOperation({ summary: 'Postos da rede do Prime com o último preço de cada produto' })
  @ApiConsultaZod(filtrosPostosSchema)
  @ApiOkResponse(respostaLista(postoRespostaSchema))
  listar(@Query(new ZodPipe(filtrosPostosSchema)) filtros: FiltrosPostos) {
    return this.postos.listar(filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe do posto' })
  @ApiOkResponse(respostaUm(postoRespostaSchema))
  detalhe(@Param('id', idPipe) id: string) {
    return this.postos.detalhe(id);
  }

  @Patch(':id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({
    summary: 'Corrige posto e preço do litro (Cadastro › Postos e preços; só gestão de frota)',
  })
  @ApiCorpoZod(corrigirPostoSchema)
  @ApiOkResponse(respostaUm(postoRespostaSchema))
  corrigir(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(corrigirPostoSchema)) dados: CorrigirPosto,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.postos.corrigir(id, dados, usuario);
  }
}
