// Rotas da lista de gestão, da ficha do veículo, dos condutores vinculados, da linha do tempo,
// do CRLV e do intervalo de revisão (F01, #49). Registrado ANTES do VeiculosController no
// módulo: `GET /veiculos/gestao` não pode cair em `GET /veiculos/:id`.
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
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
import { TAMANHO_MAXIMO_EVIDENCIA } from '../armazenamento/evidencias.schema';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { idPipe } from '../comum/id-pipe';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { CrlvService, type ArquivoCrlv } from './crlv.service';
import {
  condutorFichaSchema,
  crlvMetadadosSchema,
  enviarCrlvSchema,
  eventoLinhaDoTempoSchema,
  fichaRespostaSchema,
  filtrosGestaoSchema,
  filtrosLinhaDoTempoSchema,
  intervaloRevisaoRespostaSchema,
  intervaloRevisaoSchema,
  liberarCrlvSchema,
  veiculoGestaoSchema,
  vincularCondutoresSchema,
  type EnviarCrlv,
  type FiltrosGestao,
  type FiltrosLinhaDoTempo,
  type IntervaloRevisaoEntrada,
  type LiberarCrlv,
  type VincularCondutores,
} from './ficha.schema';
import { FichaVeiculoService } from './ficha.service';

const lista = (schema: Parameters<typeof esquemaOpenApi>[0]) => ({
  schema: { type: 'array' as const, items: esquemaOpenApi(schema, 'output') },
});
const crlvDoc = { schema: esquemaOpenApi(crlvMetadadosSchema, 'output') };

@ApiTags('veiculos')
@ApiBearerAuth()
@Controller('veiculos')
export class FichaVeiculoController {
  constructor(
    private readonly ficha: FichaVeiculoService,
    private readonly crlv: CrlvService,
  ) {}

  @Get('gestao')
  @ExigeEscopo('veiculos:ler')
  @ApiOperation({
    summary: 'Lista de gestão: frota, condutores, próxima revisão (estimada) e CRLV',
    description: 'Respeita o escopo da sessão (C4). Uma consulta por tabela.',
  })
  @ApiConsultaZod(filtrosGestaoSchema)
  @ApiOkResponse(lista(veiculoGestaoSchema))
  gestao(
    @Query(new ZodPipe(filtrosGestaoSchema)) filtros: FiltrosGestao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.ficha.gestao(filtros, usuario);
  }

  @Get(':id/ficha')
  @ExigeEscopo('veiculos:ler')
  @ApiOperation({ summary: 'Cabeçalho e KPIs da ficha do veículo (fora do escopo = 404)' })
  @ApiOkResponse({ schema: esquemaOpenApi(fichaRespostaSchema, 'output') })
  detalhe(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.ficha.ficha(id, usuario);
  }

  @Get(':id/condutores')
  @ExigeEscopo('veiculos:ler')
  @ApiOperation({ summary: 'Condutores vinculados (telefone mascarado sem dados_pessoais:ler)' })
  @ApiOkResponse(lista(condutorFichaSchema))
  condutores(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.ficha.condutores(id, usuario);
  }

  @Put(':id/condutores')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({
    summary: 'Substitui os condutores vinculados (gestão de frota)',
    description: 'Mantém veiculos.condutor_id = principal (padrão: o primeiro da lista).',
  })
  @ApiCorpoZod(vincularCondutoresSchema)
  @ApiOkResponse(lista(condutorFichaSchema))
  vincular(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(vincularCondutoresSchema)) corpo: VincularCondutores,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.ficha.vincular(id, corpo, usuario);
  }

  @Get(':id/linha-do-tempo')
  @ExigeEscopo('veiculos:ler')
  @ApiOperation({ summary: 'Checklists, abastecimentos, chamados e auditoria, do mais novo' })
  @ApiConsultaZod(filtrosLinhaDoTempoSchema)
  @ApiOkResponse(lista(eventoLinhaDoTempoSchema))
  linhaDoTempo(
    @Param('id', idPipe) id: string,
    @Query(new ZodPipe(filtrosLinhaDoTempoSchema)) filtros: FiltrosLinhaDoTempo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.ficha.linhaDoTempo(id, filtros.limite, usuario);
  }

  @Post(':id/crlv')
  @ExigeEscopo('documentos:enviar')
  @UseInterceptors(
    FileInterceptor('arquivo', { limits: { fileSize: TAMANHO_MAXIMO_EVIDENCIA, files: 1 } }),
  )
  @ApiOperation({
    summary: 'Envia o CRLV (PDF, JPEG ou PNG até 10 MB) com a validade',
    description: 'Arquivo novo volta a "não liberado" para o condutor.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['arquivo', 'vencimento'],
      properties: {
        arquivo: { type: 'string', format: 'binary' },
        ...esquemaOpenApi(enviarCrlvSchema).properties,
      },
    },
  })
  @ApiOkResponse(crlvDoc)
  enviarCrlv(
    @Param('id', idPipe) id: string,
    @UploadedFile() arquivo: ArquivoCrlv | undefined,
    @Body(new ZodPipe(enviarCrlvSchema)) campos: EnviarCrlv,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.crlv.enviar(id, arquivo, campos, usuario);
  }

  @Post(':id/crlv/liberar')
  @HttpCode(200)
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Libera ou revoga o CRLV para o condutor (422 sem arquivo)' })
  @ApiCorpoZod(liberarCrlvSchema)
  @ApiOkResponse(crlvDoc)
  liberarCrlv(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(liberarCrlvSchema)) corpo: LiberarCrlv,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.crlv.liberar(id, corpo.liberado, usuario);
  }

  @Get(':id/crlv')
  @ApiOperation({
    summary: 'Metadados do CRLV',
    description:
      'Gestão: documentos:ler. Condutor: só vinculado e com o CRLV liberado (senão 404).',
  })
  @ApiOkResponse(crlvDoc)
  metadadosCrlv(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.crlv.metadados(id, usuario);
  }

  @Get(':id/crlv/arquivo')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Arquivo do CRLV (mesma regra dos metadados; audita o download)' })
  async arquivoCrlv(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    const { conteudo, mimetype, nome } = await this.crlv.arquivo(id, usuario);
    return new StreamableFile(conteudo, {
      type: mimetype,
      disposition: `attachment; filename="${nome}"`,
    });
  }
}

@ApiTags('veiculos')
@ApiBearerAuth()
@Controller('intervalos-revisao')
export class IntervalosRevisaoController {
  constructor(private readonly ficha: FichaVeiculoService) {}

  @Get()
  @ExigeEscopo('veiculos:ler')
  @ApiOperation({ summary: 'Intervalos de revisão por modelo (sem linha = 10.000 km)' })
  @ApiOkResponse(lista(intervaloRevisaoRespostaSchema))
  listar() {
    return this.ficha.intervalos();
  }

  @Put()
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Cria ou altera o intervalo de revisão de um modelo' })
  @ApiCorpoZod(intervaloRevisaoSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(intervaloRevisaoRespostaSchema, 'output') })
  salvar(
    @Body(new ZodPipe(intervaloRevisaoSchema)) corpo: IntervaloRevisaoEntrada,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.ficha.salvarIntervalo(corpo, usuario);
  }
}
