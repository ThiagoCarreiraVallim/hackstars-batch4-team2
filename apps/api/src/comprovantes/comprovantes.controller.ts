import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { Idempotente } from '../comum/idempotencia.interceptor';
import { ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { ComprovantesService } from './comprovantes.service';
import {
  comprovanteRespostaSchema,
  criarComprovanteSchema,
  type CriarComprovante,
} from './comprovantes.schema';

@ApiTags('abastecimentos')
@ApiBearerAuth()
@Controller('abastecimentos/comprovantes')
export class ComprovantesController {
  constructor(private readonly comprovantes: ComprovantesService) {}

  @Post()
  @Idempotente()
  @ApiOperation({ summary: 'Registra o comprovante (cupom) do abastecimento' })
  @ApiCorpoZod(criarComprovanteSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(comprovanteRespostaSchema, 'output') })
  registrar(
    @Body(new ZodPipe(criarComprovanteSchema)) dados: CriarComprovante,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.comprovantes.registrar(dados, atorId(usuario));
  }
}
