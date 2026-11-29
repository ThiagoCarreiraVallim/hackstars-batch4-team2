import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  StreamableFile,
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
import { ExigeEscopo, UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { ImportacoesService, TAMANHO_MAXIMO } from './importacoes.service';
import {
  FONTES_PLANILHA,
  VALORES_ENVIO,
  enviarImportacaoSchema,
  filtrosImportacoesSchema,
  fonteModeloSchema,
  importacaoRespostaSchema,
  type ArquivoEnviado,
  type EnviarImportacao,
  type FiltrosImportacoes,
  type FontePlanilha,
} from './importacoes.schema';

// gestor de frota (veiculos:editar e integracoes:gerir, #127); os outros níveis recebem 403
@ApiTags('importacoes')
@ApiBearerAuth()
@ExigeEscopo('veiculos:editar', 'integracoes:gerir')
@Controller('importacoes')
export class ImportacoesController {
  constructor(private readonly importacoes: ImportacoesService) {}

  @Post()
  @ApiOperation({
    summary:
      'Envia planilha .xlsx (relação de veículos, custo operacional, base de pessoas) ou o mapa de unidades (.csv ou .xlsx): prévia com aplicar=false, grava com aplicar=true',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['arquivo', 'fonte'],
      properties: {
        arquivo: { type: 'string', format: 'binary' },
        fonte: { type: 'string', enum: [...FONTES_PLANILHA] },
        aplicar: { type: 'boolean', default: false },
        ano: { type: 'integer', description: 'planilha_orcamento' },
        filial_id: { type: 'string', format: 'uuid', description: 'planilha_orcamento' },
        valores: {
          type: 'string',
          enum: [...VALORES_ENVIO],
          default: 'previsto',
          description: 'planilha_orcamento sem a linha P R D: o que é o valor de cada área',
        },
        empresa_id: { type: 'string', format: 'uuid', description: 'planilha_pessoas' },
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

  @Get('modelos/:fonte')
  @ApiOperation({ summary: 'Modelo sintético da planilha da fonte (sem dado real), para baixar' })
  async modelo(@Param('fonte', new ZodPipe(fonteModeloSchema)) fonte: FontePlanilha) {
    const m = await this.importacoes.modelo(fonte);
    return new StreamableFile(m.conteudo, {
      type: m.tipo,
      disposition: `attachment; filename="${m.nomeArquivo}"`,
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe da importação com os erros por linha' })
  @ApiOkResponse(respostaUm(importacaoRespostaSchema))
  detalhe(@Param('id', idPipe) id: string) {
    return this.importacoes.detalhe(id);
  }
}
