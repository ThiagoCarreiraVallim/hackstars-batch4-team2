// Identidade, consentimento e auditoria do agente de WhatsApp (#100). Só o token de
// serviço do agente chama; sessão de pessoa recebe 403.
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import {
  consentimentoRespostaSchema,
  consentimentoSchema,
  consultaIdentidadeSchema,
  identidadeSchema,
  perguntaSchema,
  type Consentimento,
  type ConsultaIdentidade,
  type Pergunta,
} from './agente-identidade.schema';
import { AgenteIdentidadeService, exigirServico } from './agente-identidade.service';

const SO_SERVICO = 'Só o token de serviço do agente.';

@ApiTags('agente')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: SO_SERVICO })
@Controller('agente')
export class AgenteIdentidadeController {
  constructor(private readonly identidades: AgenteIdentidadeService) {}

  @Get('identidade')
  @ApiOperation({
    summary: 'Quem é o número do WhatsApp: usuário, condutor, os dois ou desconhecido',
    description:
      'Procura em `usuarios.telefone` e em `telefones_pessoa`, com e sem o nono dígito. ' +
      'Usuário suspenso ou inativo não é atendido. ' +
      SO_SERVICO,
  })
  @ApiConsultaZod(consultaIdentidadeSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(identidadeSchema, 'output') })
  identidade(
    @Query(new ZodPipe(consultaIdentidadeSchema)) consulta: ConsultaIdentidade,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    exigirServico(usuario);
    return this.identidades.identidade(consulta.telefone);
  }

  @Post('consentimento')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Grava (SIM) ou revoga (SAIR) o consentimento LGPD do usuário',
    description: 'Fica no audit_log. ' + SO_SERVICO,
  })
  @ApiCorpoZod(consentimentoSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(consentimentoRespostaSchema, 'output') })
  @ApiNotFoundResponse({ description: 'Usuário não existe ou está inativo.' })
  consentimento(
    @Body(new ZodPipe(consentimentoSchema)) dados: Consentimento,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    exigirServico(usuario);
    return this.identidades.consentimento(dados);
  }

  @Post('perguntas')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Audita uma pergunta ao agente (tamanho e ferramentas, sem o texto)',
    description: SO_SERVICO,
  })
  @ApiCorpoZod(perguntaSchema)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Usuário não existe ou está inativo.' })
  async pergunta(
    @Body(new ZodPipe(perguntaSchema)) dados: Pergunta,
    @UsuarioAtual() usuario: Autenticado,
  ): Promise<void> {
    exigirServico(usuario);
    await this.identidades.registrarPergunta(dados);
  }
}
