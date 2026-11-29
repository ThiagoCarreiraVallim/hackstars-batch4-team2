import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { ExigeEscopo, UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { ManutencaoService } from './manutencao.service';
import {
  atualizarManutencaoSchema,
  atualizarOrdemSchema,
  atualizarRevisaoSchema,
  criarManutencaoSchema,
  criarOrdemSchema,
  criarRevisaoSchema,
  filtrosManutencoesSchema,
  filtrosOrdensSchema,
  filtrosRevisoesSchema,
  manutencaoRespostaSchema,
  ordemRespostaSchema,
  revisaoRespostaSchema,
  type AtualizarManutencao,
  type AtualizarOrdem,
  type AtualizarRevisao,
  type CriarManutencao,
  type CriarOrdem,
  type CriarRevisao,
  type FiltrosManutencoes,
  type FiltrosOrdens,
  type FiltrosRevisoes,
} from './manutencao.schema';

@ApiTags('manutencao')
@ApiBearerAuth()
@Controller()
export class ManutencaoController {
  constructor(private readonly servico: ManutencaoService) {}

  @Get('ordens-servico')
  @ExigeEscopo('manutencoes:ler')
  @ApiOperation({
    summary: 'Ordens de serviço (cadastro manual da gestão)',
    description: 'C4: o gestor de filial vê as OS da filial e dos setores dele.',
  })
  @ApiConsultaZod(filtrosOrdensSchema)
  @ApiOkResponse(respostaLista(ordemRespostaSchema))
  ordens(
    @Query(new ZodPipe(filtrosOrdensSchema)) f: FiltrosOrdens,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.ordens(f, new Date(), escopoDaSessao(u));
  }

  @Get('ordens-servico/:id')
  @ExigeEscopo('manutencoes:ler')
  @ApiOkResponse(respostaUm(ordemRespostaSchema))
  ordem(@Param('id', idPipe) id: string, @UsuarioAtual() u: Autenticado) {
    return this.servico.ordemDetalhe(id, new Date(), escopoDaSessao(u));
  }

  @Post('ordens-servico')
  @ExigeEscopo('manutencoes:editar')
  @ApiOperation({ summary: 'Abre OS (código OS-AAAAMMDD-NNNN gerado)' })
  @ApiCorpoZod(criarOrdemSchema)
  @ApiOkResponse(respostaUm(ordemRespostaSchema))
  criarOrdem(@Body(new ZodPipe(criarOrdemSchema)) d: CriarOrdem, @UsuarioAtual() u: Autenticado) {
    return this.servico.criarOrdem(d, atorId(u), new Date(), escopoDaSessao(u));
  }

  @Patch('ordens-servico/:id')
  @ExigeEscopo('manutencoes:editar')
  @ApiOperation({ summary: 'Atualiza OS (situação concluida grava concluida_em)' })
  @ApiCorpoZod(atualizarOrdemSchema)
  @ApiOkResponse(respostaUm(ordemRespostaSchema))
  atualizarOrdem(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarOrdemSchema)) d: AtualizarOrdem,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.atualizarOrdem(id, d, atorId(u), new Date(), escopoDaSessao(u));
  }

  @Get('manutencoes')
  @ApiOperation({ summary: 'Manutenções realizadas nos veículos' })
  @ApiConsultaZod(filtrosManutencoesSchema)
  @ApiOkResponse(respostaLista(manutencaoRespostaSchema))
  manutencoes(@Query(new ZodPipe(filtrosManutencoesSchema)) f: FiltrosManutencoes) {
    return this.servico.manutencoes(f);
  }

  @Get('manutencoes/:id')
  @ApiOkResponse(respostaUm(manutencaoRespostaSchema))
  manutencao(@Param('id', idPipe) id: string) {
    return this.servico.manutencaoDetalhe(id);
  }

  @Post('manutencoes')
  @ApiOperation({ summary: 'Registra manutenção (pode dar baixa numa revisão programada)' })
  @ApiCorpoZod(criarManutencaoSchema)
  @ApiOkResponse(respostaUm(manutencaoRespostaSchema))
  criarManutencao(
    @Body(new ZodPipe(criarManutencaoSchema)) d: CriarManutencao,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.criarManutencao(d, atorId(u));
  }

  @Patch('manutencoes/:id')
  @ApiCorpoZod(atualizarManutencaoSchema)
  @ApiOkResponse(respostaUm(manutencaoRespostaSchema))
  atualizarManutencao(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarManutencaoSchema)) d: AtualizarManutencao,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.atualizarManutencao(id, d, atorId(u));
  }

  @Get('revisoes-programadas')
  @ApiOperation({ summary: 'Revisões programadas com vencimento por data ou km' })
  @ApiConsultaZod(filtrosRevisoesSchema)
  @ApiOkResponse(respostaLista(revisaoRespostaSchema))
  revisoes(@Query(new ZodPipe(filtrosRevisoesSchema)) f: FiltrosRevisoes) {
    return this.servico.revisoes(f);
  }

  @Get('revisoes-programadas/:id')
  @ApiOkResponse(respostaUm(revisaoRespostaSchema))
  revisao(@Param('id', idPipe) id: string) {
    return this.servico.revisaoDetalhe(id);
  }

  @Post('revisoes-programadas')
  @ApiCorpoZod(criarRevisaoSchema)
  @ApiOkResponse(respostaUm(revisaoRespostaSchema))
  criarRevisao(
    @Body(new ZodPipe(criarRevisaoSchema)) d: CriarRevisao,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.criarRevisao(d, atorId(u));
  }

  @Patch('revisoes-programadas/:id')
  @ApiCorpoZod(atualizarRevisaoSchema)
  @ApiOkResponse(respostaUm(revisaoRespostaSchema))
  atualizarRevisao(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarRevisaoSchema)) d: AtualizarRevisao,
    @UsuarioAtual() u: Autenticado,
  ) {
    return this.servico.atualizarRevisao(id, d, atorId(u));
  }
}
