import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiCorpoZod, ZodPipe } from '../comum/zod';
import {
  codigoModeloSchema,
  configuracaoModeloSchema,
  novaVersaoSchema,
  versaoModeloSchema,
  type NovaVersao,
} from './checklist-versoes.schema';
import { ChecklistVersoesService } from './checklist-versoes.service';

@ApiTags('checklists')
@ApiBearerAuth()
@Controller('checklist-modelos')
export class ChecklistVersoesController {
  constructor(private readonly versoes: ChecklistVersoesService) {}

  @Get('configuracao')
  @ApiOperation({
    summary: 'Modelo de checklist vigente para editar (F14)',
    description:
      'Fotos e perguntas, inclusive as desligadas, com "abre chamado", categoria e resposta-problema. O PWA e o agente leem GET /checklist-modelos/vigente.',
  })
  @ApiOkResponse(respostaUm(configuracaoModeloSchema))
  configuracao() {
    return this.versoes.configuracao();
  }

  @Get(':codigo/versoes')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Histórico de versões do modelo, com o resumo de cada mudança' })
  @ApiOkResponse(respostaLista(versaoModeloSchema))
  historico(@Param('codigo', new ZodPipe(codigoModeloSchema)) codigo: string) {
    return this.versoes.versoes(codigo);
  }

  @Post(':id/versoes')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({
    summary: 'Grava uma versão nova do modelo (versão base + 1)',
    description:
      '409 se a versão base não é mais a vigente; 400 com `mensagens` se a edição não vale (ex.: foto do painel desligada).',
  })
  @ApiCorpoZod(novaVersaoSchema)
  @ApiOkResponse(respostaUm(configuracaoModeloSchema))
  novaVersao(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(novaVersaoSchema)) corpo: NovaVersao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.versoes.novaVersao(id, corpo, atorId(usuario));
  }
}
