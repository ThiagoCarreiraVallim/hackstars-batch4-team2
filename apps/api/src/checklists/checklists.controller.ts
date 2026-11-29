import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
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
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { TAMANHO_MAXIMO_EVIDENCIA } from '../armazenamento/evidencias.schema';
import { idPipe } from '../comum/id-pipe';
import { Idempotente } from '../comum/idempotencia.interceptor';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { ChecklistsService, type ArquivoEnviado } from './checklists.service';
import {
  aprovacaoRespostaSchema,
  aprovarChecklistSchema,
  checklistRespostaSchema,
  criarChecklistSchema,
  enviarFotoSchema,
  filtrosChecklistsSchema,
  filtrosSemanaSchema,
  fotoRespostaSchema,
  linhaSemanaSchema,
  recusaRespostaSchema,
  recusarChecklistSchema,
  revisarChecklistSchema,
  type AprovarChecklist,
  type CriarChecklist,
  type EnviarFoto,
  type FiltrosChecklists,
  type FiltrosSemana,
  type RecusarChecklist,
  type RevisarChecklist,
} from './checklists.schema';
import { ChecklistSemanalService } from './semanal/checklist-semanal.service';

const checklistDoc = esquemaOpenApi(checklistRespostaSchema, 'output');

@ApiTags('checklists')
@ApiBearerAuth()
@Controller('checklists')
export class ChecklistsController {
  constructor(
    private readonly checklists: ChecklistsService,
    private readonly semanal: ChecklistSemanalService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Checklists (ex.: ?revisao=pendente para a fila da gestão)' })
  @ApiConsultaZod(filtrosChecklistsSchema)
  @ApiOkResponse({ schema: { type: 'array', items: checklistDoc } })
  listar(@Query(new ZodPipe(filtrosChecklistsSchema)) filtros: FiltrosChecklists) {
    return this.checklists.listar(filtros);
  }

  @Get('fotos/:fotoId/arquivo')
  @ApiOperation({ summary: 'Arquivo da foto (do storage local ou S3)' })
  async arquivo(@Param('fotoId', idPipe) fotoId: string) {
    const { conteudo, mimetype } = await this.checklists.arquivoDaFoto(fotoId);
    return new StreamableFile(conteudo, { type: mimetype });
  }

  @Get('semana')
  @ApiOperation({
    summary: 'Checklist semanal por veículo (C2): prazo sexta 17h em Cuiabá',
    description:
      'Status calculado na leitura: bloqueado, em_aprovacao, vence_24h, pendente, entregue ' +
      '(nessa ordem). Condutor sem checklists:ler vê só os veículos que usa.',
  })
  @ApiConsultaZod(filtrosSemanaSchema)
  @ApiOkResponse({ schema: { type: 'array', items: esquemaOpenApi(linhaSemanaSchema, 'output') } })
  semana(
    @Query(new ZodPipe(filtrosSemanaSchema)) filtros: FiltrosSemana,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.semanal.semana(usuario, filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe com fotos e danos' })
  @ApiOkResponse({ schema: checklistDoc })
  detalhe(@Param('id', idPipe) id: string) {
    return this.checklists.detalhe(id);
  }

  @Post()
  @Idempotente()
  @ApiOperation({
    summary: 'Registra o checklist e libera o veículo na hora',
    description:
      'Fotos em base64 com SHA-256 (conferido). Sem posição, seguem a ordem das fotos ' +
      'exigidas do modelo. Revisão da gestão e validação por IA ficam pendentes (R10).',
  })
  @ApiCorpoZod(criarChecklistSchema)
  @ApiOkResponse({ schema: checklistDoc })
  registrar(
    @Body(new ZodPipe(criarChecklistSchema)) dados: CriarChecklist,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.checklists.registrar(dados, atorId(usuario));
  }

  @Post(':id/fotos')
  @UseInterceptors(
    FileInterceptor('arquivo', { limits: { fileSize: TAMANHO_MAXIMO_EVIDENCIA, files: 1 } }),
  )
  @ApiOperation({ summary: 'Envia uma foto do checklist (multipart, campo "arquivo")' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['arquivo', 'posicao'],
      properties: {
        arquivo: { type: 'string', format: 'binary' },
        ...esquemaOpenApi(enviarFotoSchema).properties,
      },
    },
  })
  @ApiOkResponse({ schema: esquemaOpenApi(fotoRespostaSchema, 'output') })
  enviarFoto(
    @Param('id', idPipe) id: string,
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
    @Body(new ZodPipe(enviarFotoSchema)) campos: EnviarFoto,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.checklists.enviarFoto(id, arquivo, campos, atorId(usuario));
  }

  @Post(':id/aprovar')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Aprova um checklist em aprovação (C2) e libera o cartão',
    description:
      'Gestor de filial (da filial do veículo) ou gestão de frota, com checklists:aprovar. ' +
      'Pelo token de serviço (agente), pessoa_id é obrigatório. Reenvio do mesmo gestor = 200.',
  })
  @ApiCorpoZod(aprovarChecklistSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(aprovacaoRespostaSchema, 'output') })
  aprovar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(aprovarChecklistSchema)) corpo: AprovarChecklist,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.semanal.aprovar(id, corpo, usuario);
  }

  @Post(':id/recusar')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Recusa um checklist já enviado e pede um novo ao condutor',
    description:
      'Invalidação lógica (nunca apaga): o checklist fica no histórico como recusado e deixa ' +
      'de contar. A semana do veículo volta a pendente; se o prazo já passou, o cartão volta ' +
      'a ser bloqueado. Gestão de frota em tudo; gestor de filial só no escopo dele. ' +
      'Idempotente (recusar de novo = 200 com o estado atual). Avisa o condutor pelo WhatsApp.',
  })
  @ApiCorpoZod(recusarChecklistSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(recusaRespostaSchema, 'output') })
  recusar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(recusarChecklistSchema)) corpo: RecusarChecklist,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.semanal.recusar(id, corpo, usuario);
  }

  @Patch(':id/revisao')
  @ApiOperation({ summary: 'Revisão da gestão: aprovar/recusar e apontar danos (R10)' })
  @ApiCorpoZod(revisarChecklistSchema)
  @ApiOkResponse({ schema: checklistDoc })
  revisar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(revisarChecklistSchema)) dados: RevisarChecklist,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.checklists.revisar(id, dados, atorId(usuario));
  }
}

@ApiTags('checklists')
@ApiBearerAuth()
@Controller('veiculos/:veiculoId/checklists')
export class ChecklistsVeiculoController {
  constructor(private readonly checklists: ChecklistsService) {}

  @Get('ultimo')
  @ApiOperation({ summary: 'Último checklist do veículo (404 = nenhum)' })
  @ApiOkResponse({ schema: checklistDoc })
  ultimo(@Param('veiculoId', idPipe) veiculoId: string) {
    return this.checklists.ultimo(veiculoId);
  }
}
