import { Body, Controller, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../../auth/usuario-atual';
import { TAMANHO_MAXIMO_EVIDENCIA } from '../../armazenamento/evidencias.schema';
import { ZodPipe, esquemaOpenApi } from '../../comum/zod';
import {
  preValidacaoRespostaSchema,
  preValidarFotoSchema,
  type PreValidarFoto,
} from './pre-validacao.schema';
import { PreValidacaoService, type ArquivoPreValidacao } from './pre-validacao.service';

@ApiTags('checklists')
@ApiBearerAuth()
@Controller('checklists/fotos/pre-validacao')
export class PreValidacaoController {
  constructor(private readonly preValidacao: PreValidacaoService) {}

  @Post()
  @HttpCode(200)
  @ExigeEscopo('checklists:criar')
  @UseInterceptors(
    FileInterceptor('arquivo', { limits: { fileSize: TAMANHO_MAXIMO_EVIDENCIA, files: 1 } }),
  )
  @ApiOperation({
    summary: 'Analisa uma foto do checklist logo depois da captura (nada é gravado)',
    description:
      'Mesmas regras do worker (Rekognition, até 5 MB, 8 s). Devolve aprovada, reprovada ou ' +
      'indefinida (sem IA, timeout) com motivo e dicas para o condutor, e um validacao_token ' +
      '(30 min) para mandar no envio final. 30 chamadas por minuto por usuário (429).',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['arquivo'],
      properties: {
        arquivo: { type: 'string', format: 'binary' },
        foto_exigida_id: { type: 'string', format: 'uuid' },
        posicao: { type: 'string' },
        veiculo_id: { type: 'string', format: 'uuid' },
      },
    },
  })
  @ApiOkResponse({ schema: esquemaOpenApi(preValidacaoRespostaSchema, 'output') })
  preValidar(
    @UploadedFile() arquivo: ArquivoPreValidacao | undefined,
    @Body(new ZodPipe(preValidarFotoSchema)) campos: PreValidarFoto,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.preValidacao.preValidar(arquivo, campos, usuario);
  }
}
