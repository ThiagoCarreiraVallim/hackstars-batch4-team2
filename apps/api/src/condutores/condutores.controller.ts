import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { CondutoresService } from './condutores.service';
import {
  condutorRespostaSchema,
  detalheCondutorSchema,
  filtrosCondutoresSchema,
  type ConsultaDetalheCondutor,
  type FiltrosCondutores,
} from './condutores.schema';

@ApiTags('condutores')
@ApiBearerAuth()
@Controller('condutores')
export class CondutoresController {
  constructor(private readonly condutores: CondutoresService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista condutores com alerta de CNH (CPF/CNH mascarados por padrão)',
  })
  @ApiConsultaZod(filtrosCondutoresSchema)
  @ApiOkResponse(respostaLista(condutorRespostaSchema))
  listar(
    @Query(new ZodPipe(filtrosCondutoresSchema)) filtros: FiltrosCondutores,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.condutores.listar(filtros, usuario, escopoDaSessao(usuario));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe do condutor, com veículos fixos e alerta de CNH' })
  @ApiConsultaZod(detalheCondutorSchema)
  @ApiOkResponse(respostaUm(condutorRespostaSchema))
  detalhe(
    @Param('id', idPipe) id: string,
    @Query(new ZodPipe(detalheCondutorSchema)) consulta: ConsultaDetalheCondutor,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.condutores.detalhe(id, consulta, usuario, escopoDaSessao(usuario));
  }
}
