import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { Idempotente } from '../comum/idempotencia.interceptor';
import { ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { KmRegistrosService } from './km-registros.service';
import {
  criarRegistroKmSchema,
  registroKmRespostaSchema,
  type CriarRegistroKm,
} from './km-registros.schema';

@ApiTags('km')
@ApiBearerAuth()
@Controller('km-registros')
export class KmRegistrosController {
  constructor(private readonly km: KmRegistrosService) {}

  @Post()
  @Idempotente()
  @ApiOperation({
    summary: 'Registra o km do hodômetro (texto ou foto do painel)',
    description: 'Entra pendente de revisão (R10). O km atual do veículo só sobe.',
  })
  @ApiCorpoZod(criarRegistroKmSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(registroKmRespostaSchema, 'output') })
  registrar(
    @Body(new ZodPipe(criarRegistroKmSchema)) dados: CriarRegistroKm,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.km.registrar(dados, atorId(usuario));
  }
}
