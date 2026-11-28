import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { OrcamentosService } from './orcamentos.service';
import {
  atualizarOrcamentoSchema,
  filtrosOrcamentoSchema,
  linhaOrcamentoSchema,
  resumoOrcamentoSchema,
  salvarOrcamentoSchema,
  type AtualizarOrcamento,
  type FiltrosOrcamento,
  type ResumoOrcamento,
  type SalvarOrcamento,
} from './orcamentos.schema';

@ApiTags('orcamentos')
@ApiBearerAuth()
@Controller('orcamentos')
export class OrcamentosController {
  constructor(private readonly orcamentos: OrcamentosService) {}

  @Get()
  @ApiOperation({ summary: 'Linhas do orçamento (unidade × área × categoria × mês)' })
  @ApiConsultaZod(filtrosOrcamentoSchema)
  @ApiOkResponse(respostaLista(linhaOrcamentoSchema))
  listar(@Query(new ZodPipe(filtrosOrcamentoSchema)) filtros: FiltrosOrcamento) {
    return this.orcamentos.listar(filtros);
  }

  @Get('resumo')
  @ApiOperation({ summary: 'Previsto × realizado, desvio e % da meta por área, categoria, mês...' })
  @ApiConsultaZod(resumoOrcamentoSchema)
  resumo(@Query(new ZodPipe(resumoOrcamentoSchema)) filtros: ResumoOrcamento) {
    return this.orcamentos.resumo(filtros);
  }

  @Post()
  @ApiOperation({ summary: 'Lança ou atualiza uma linha (upsert pela chave do mês)' })
  @ApiCorpoZod(salvarOrcamentoSchema)
  @ApiOkResponse(respostaUm(linhaOrcamentoSchema))
  salvar(
    @Body(new ZodPipe(salvarOrcamentoSchema)) dados: SalvarOrcamento,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.orcamentos.salvar(dados, atorId(usuario));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ajusta previsto ou realizado (ex.: financeiro local)' })
  @ApiCorpoZod(atualizarOrcamentoSchema)
  @ApiOkResponse(respostaUm(linhaOrcamentoSchema))
  atualizar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarOrcamentoSchema)) dados: AtualizarOrcamento,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.orcamentos.atualizar(id, dados, atorId(usuario));
  }
}
