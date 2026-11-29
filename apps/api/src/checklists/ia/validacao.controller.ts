import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, type Autenticado } from '../../auth/usuario-atual';
import { idPipe } from '../../comum/id-pipe';
import { esquemaOpenApi } from '../../comum/zod';
import { validacaoChecklistSchema } from './validacao.schema';
import { ValidacaoFotosService } from './validacao-fotos.service';

@ApiTags('checklists')
@ApiBearerAuth()
@Controller('checklists/:id/validacao')
export class ValidacaoController {
  constructor(private readonly validacao: ValidacaoFotosService) {}

  @Get()
  @ApiOperation({
    summary: 'Validação das fotos por IA (Rekognition) e as posições a refazer',
    description:
      'Token de serviço, escopo checklists:ler ou o próprio condutor do checklist. A foto ' +
      'reprovada é reenviada em POST /checklists/:id/fotos e validada de novo.',
  })
  @ApiOkResponse({ schema: esquemaOpenApi(validacaoChecklistSchema, 'output') })
  consultar(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.validacao.consultar(id, usuario);
  }
}
