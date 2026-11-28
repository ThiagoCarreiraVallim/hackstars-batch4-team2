import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { ImportacoesService, TAMANHO_MAXIMO } from './importacoes.service';
import {
  enviarImportacaoSchema,
  filtrosImportacoesSchema,
  importacaoRespostaSchema,
  type ArquivoEnviado,
  type EnviarImportacao,
  type FiltrosImportacoes,
} from './importacoes.schema';

@ApiTags('importacoes')
@ApiBearerAuth()
@Controller('importacoes')
export class ImportacoesController {
  constructor(private readonly importacoes: ImportacoesService) {}

  @Post()
  @ApiOperation({
    summary:
      'Envia planilha .xlsx (relação de veículos ou custo operacional): prévia com aplicar=false, grava com aplicar=true',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['arquivo', 'fonte'],
      properties: {
        arquivo: { type: 'string', format: 'binary' },
        fonte: { type: 'string', enum: ['planilha_frota', 'planilha_orcamento'] },
        aplicar: { type: 'boolean', default: false },
        ano: { type: 'integer', description: 'planilha_orcamento' },
        filial_id: { type: 'string', format: 'uuid', description: 'planilha_orcamento' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('arquivo', { limits: { fileSize: TAMANHO_MAXIMO } }))
  enviar(
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
    @Body(new ZodPipe(enviarImportacaoSchema)) dados: EnviarImportacao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.importacoes.enviar(arquivo, dados, atorId(usuario));
  }

  @Get()
  @ApiOperation({ summary: 'Importações recebidas' })
  @ApiConsultaZod(filtrosImportacoesSchema)
  @ApiOkResponse(respostaLista(importacaoRespostaSchema))
  listar(@Query(new ZodPipe(filtrosImportacoesSchema)) filtros: FiltrosImportacoes) {
    return this.importacoes.listar(filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe da importação com os erros por linha' })
  @ApiOkResponse(respostaUm(importacaoRespostaSchema))
  detalhe(@Param('id', idPipe) id: string) {
    return this.importacoes.detalhe(id);
  }
}
