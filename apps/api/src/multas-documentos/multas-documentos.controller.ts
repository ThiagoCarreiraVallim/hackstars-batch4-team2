import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { MultasDocumentosService } from './multas-documentos.service';
import {
  atualizarDocumentoSchema,
  atualizarMultaSchema,
  criarDocumentoSchema,
  criarMultaSchema,
  documentoRespostaSchema,
  filtrosDocumentosSchema,
  filtrosMultasSchema,
  multaRespostaSchema,
  type AtualizarDocumento,
  type AtualizarMulta,
  type CriarDocumento,
  type CriarMulta,
  type FiltrosDocumentos,
  type FiltrosMultas,
} from './multas-documentos.schema';

@ApiTags('multas-documentos')
@ApiBearerAuth()
@Controller()
export class MultasDocumentosController {
  constructor(private readonly servico: MultasDocumentosService) {}

  // GET /multas (leitura do agente) fica no módulo consultas-agente; aqui é a lista da gestão
  @Get('multas/gestao')
  @ApiOperation({ summary: 'Multas para a gestão (filtros por veículo, condutor, status, prazo)' })
  @ApiConsultaZod(filtrosMultasSchema)
  @ApiOkResponse(respostaLista(multaRespostaSchema))
  multas(@Query(new ZodPipe(filtrosMultasSchema)) f: FiltrosMultas) {
    return this.servico.multas(f);
  }

  @Get('multas/:id')
  @ApiOkResponse(respostaUm(multaRespostaSchema))
  multa(@Param('id', idPipe) id: string) {
    return this.servico.multaDetalhe(id);
  }

  @Post('multas')
  @ApiCorpoZod(criarMultaSchema)
  @ApiOkResponse(respostaUm(multaRespostaSchema))
  criarMulta(@Body(new ZodPipe(criarMultaSchema)) d: CriarMulta, @UsuarioAtual() u: Autenticado) {
    return this.servico.criarMulta(d, atorId(u));
  }

  @Patch('multas/:id')
  @ApiCorpoZod(atualizarMultaSchema)
  @ApiOkResponse(respostaUm(multaRespostaSchema))
  atualizarMulta(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarMultaSchema)) d: AtualizarMulta,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.atualizarMulta(id, d, atorId(u));
  }

  @Get('documentos')
  @ApiOperation({ summary: 'Documentos com vencimento (CRLV, IPVA, seguro, CNH...)' })
  @ApiConsultaZod(filtrosDocumentosSchema)
  @ApiOkResponse(respostaLista(documentoRespostaSchema))
  documentos(@Query(new ZodPipe(filtrosDocumentosSchema)) f: FiltrosDocumentos) {
    return this.servico.documentos(f);
  }

  @Get('documentos/:id')
  @ApiOkResponse(respostaUm(documentoRespostaSchema))
  documento(@Param('id', idPipe) id: string) {
    return this.servico.documentoDetalhe(id);
  }

  @Post('documentos')
  @ApiCorpoZod(criarDocumentoSchema)
  @ApiOkResponse(respostaUm(documentoRespostaSchema))
  criarDocumento(
    @Body(new ZodPipe(criarDocumentoSchema)) d: CriarDocumento,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.criarDocumento(d, atorId(u));
  }

  @Patch('documentos/:id')
  @ApiCorpoZod(atualizarDocumentoSchema)
  @ApiOkResponse(respostaUm(documentoRespostaSchema))
  atualizarDocumento(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarDocumentoSchema)) d: AtualizarDocumento,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.atualizarDocumento(id, d, atorId(u));
  }
}
