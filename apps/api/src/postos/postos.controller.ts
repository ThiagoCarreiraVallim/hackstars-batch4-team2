import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { PostosService } from './postos.service';
import { filtrosPostosSchema, postoRespostaSchema, type FiltrosPostos } from './postos.schema';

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
}
