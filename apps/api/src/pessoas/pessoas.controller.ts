import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { ExigeEscopo, UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe } from '../comum/id-pipe';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { PessoasService } from './pessoas.service';
import {
  atualizarTelefoneSchema,
  consultaFichaSchema,
  consultaPessoaSchema,
  fichaPessoaSchema,
  novoTelefoneSchema,
  pessoaRespostaSchema,
  telefoneRespostaSchema,
  type AtualizarTelefone,
  type ConsultaFicha,
  type ConsultaPessoa,
  type NovoTelefone,
} from './pessoas.schema';

const telefoneDoc = esquemaOpenApi(telefoneRespostaSchema, 'output');

@ApiTags('pessoas')
@ApiBearerAuth()
@Controller('pessoas')
export class PessoasController {
  constructor(private readonly pessoas: PessoasService) {}

  @Get()
  @ApiOperation({
    summary: 'Pessoa por um dos telefones dela (CPF e CNH mascarados)',
    description:
      'Procura em todos os telefones da pessoa (telefones_pessoa), com ou sem o nono dígito. ' +
      'É assim que o agente de WhatsApp reconhece quem fala. 404 = não cadastrado.',
  })
  @ApiConsultaZod(consultaPessoaSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(pessoaRespostaSchema, 'output') })
  @ApiNotFoundResponse({ description: 'Telefone não cadastrado ou cadastro inativo.' })
  porTelefone(@Query(new ZodPipe(consultaPessoaSchema)) consulta: ConsultaPessoa) {
    return this.pessoas.porTelefone(consulta.telefone);
  }

  @Get(':id')
  @ExigeEscopo('veiculos:ler')
  @ApiOperation({
    summary: 'Ficha da pessoa: cadastro, telefones, veículos e posse aberta',
    description:
      'C4: fora da área da sessão = 404. CPF, CNH e telefones mascarados; `revelar=true` ' +
      'com `dados_pessoais:ler` devolve sem máscara e grava no audit_log.',
  })
  @ApiConsultaZod(consultaFichaSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(fichaPessoaSchema, 'output') })
  @ApiNotFoundResponse({ description: 'Pessoa não existe ou está fora da sua área.' })
  ficha(
    @Param('id', idPipe) id: string,
    @Query(new ZodPipe(consultaFichaSchema)) consulta: ConsultaFicha,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.pessoas.ficha(id, consulta, usuario, escopoDaSessao(usuario));
  }

  @Get(':id/telefones')
  @ApiOperation({
    summary: 'Telefones da pessoa (o principal primeiro)',
    description:
      'Token de serviço (agente): número em E.164. Sessão: C4 (fora da área = 404, salvo o ' +
      'próprio cadastro) e número mascarado; `revelar=true` com `dados_pessoais:ler` devolve ' +
      'em E.164 e grava no audit_log.',
  })
  @ApiConsultaZod(consultaFichaSchema)
  @ApiOkResponse({ schema: { type: 'array', items: telefoneDoc } })
  @ApiNotFoundResponse({ description: 'Pessoa não existe ou está fora da sua área.' })
  telefones(
    @Param('id', idPipe) id: string,
    @Query(new ZodPipe(consultaFichaSchema)) consulta: ConsultaFicha,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.pessoas.telefones(id, usuario, escopoDaSessao(usuario), consulta.revelar);
  }

  @Post(':id/telefones')
  @ApiOperation({ summary: 'Adiciona telefone (E.164); o primeiro vira o principal' })
  @ApiCorpoZod(novoTelefoneSchema)
  @ApiOkResponse({ schema: telefoneDoc })
  @ApiConflictResponse({ description: 'O número já é de outra pessoa (ou desta).' })
  adicionar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(novoTelefoneSchema)) dados: NovoTelefone,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.pessoas.adicionarTelefone(id, dados, atorId(usuario));
  }

  @Patch(':id/telefones/:telefoneId')
  @ApiOperation({ summary: 'Marca como principal e/ou verificado' })
  @ApiCorpoZod(atualizarTelefoneSchema)
  @ApiOkResponse({ schema: telefoneDoc })
  atualizar(
    @Param('id', idPipe) id: string,
    @Param('telefoneId', idPipe) telefoneId: string,
    @Body(new ZodPipe(atualizarTelefoneSchema)) dados: AtualizarTelefone,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.pessoas.atualizarTelefone(id, telefoneId, dados, atorId(usuario));
  }

  @Delete(':id/telefones/:telefoneId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove telefone (o principal não: marque outro antes)' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'É o principal.' })
  remover(
    @Param('id', idPipe) id: string,
    @Param('telefoneId', idPipe) telefoneId: string,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.pessoas.removerTelefone(id, telefoneId, atorId(usuario));
  }
}
