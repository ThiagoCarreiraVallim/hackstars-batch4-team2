// Resumos agendados por WhatsApp (#104) da própria pessoa: sessão do web ou token delegado do
// agente (o comando "assinar resumo semanal" no WhatsApp). Token de serviço = 403.
import { Body, Controller, Get, Put } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import {
  alterarAssinaturasSchema,
  assinaturasSchema,
  type AlterarAssinaturas,
} from './agente-assinaturas.schema';
import { AgenteAssinaturasService } from './agente-assinaturas.service';

@ApiTags('agente')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Token de serviço, ou resumo fora do papel da pessoa.' })
@Controller('agente/assinaturas')
export class AgenteAssinaturasController {
  constructor(private readonly assinaturas: AgenteAssinaturasService) {}

  @Get()
  @ApiOperation({
    summary: 'Resumos no WhatsApp que a pessoa pode assinar, com o estado de cada um',
    description: 'Inclui o que falta para chegar: telefone no cadastro e o SIM no WhatsApp.',
  })
  @ApiOkResponse({ schema: esquemaOpenApi(assinaturasSchema, 'output') })
  listar(@UsuarioAtual() usuario: Autenticado) {
    return this.assinaturas.listar(usuario);
  }

  @Put()
  @ApiOperation({
    summary: 'Liga ou desliga resumos da própria pessoa (só os tipos enviados mudam)',
    description: 'Horário HH:MM em Cuiabá; dia: 1 a 7 no semanal, 1 a 28 no mensal. Auditado.',
  })
  @ApiCorpoZod(alterarAssinaturasSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(assinaturasSchema, 'output') })
  alterar(
    @Body(new ZodPipe(alterarAssinaturasSchema)) dados: AlterarAssinaturas,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.assinaturas.alterar(dados, usuario);
  }
}
