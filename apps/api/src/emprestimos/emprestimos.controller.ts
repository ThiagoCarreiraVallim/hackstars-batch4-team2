// Empréstimo entre departamentos (F01, #45). Fino: valida a borda com zod e delega ao service,
// que confere os papéis da sessão (403 em pt-BR).
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import {
  autorizacaoSchema,
  checklistEmprestimoSchema,
  criarEmprestimoSchema,
  designacaoSchema,
  detalheRespostaSchema,
  emprestimoRespostaSchema,
  filtrosDisponiveisSchema,
  filtrosEmprestimosSchema,
  filtrosEquipeSchema,
  tarefaSchema,
  veiculoDisponivelSchema,
  type Autorizacao,
  type ChecklistEmprestimo,
  type CriarEmprestimo,
  type Designacao,
  type FiltrosDisponiveis,
  type FiltrosEmprestimos,
  type FiltrosEquipe,
} from './emprestimos.schema';
import { EmprestimosService } from './emprestimos.service';

const idPipe = new ZodPipe(z.uuid({ message: 'id deve ser um UUID.' }));
const lista = (schema: z.ZodType) => ({
  schema: { type: 'array' as const, items: esquemaOpenApi(schema, 'output') },
});
const um = (schema: z.ZodType) => ({ schema: esquemaOpenApi(schema, 'output') });

@ApiTags('emprestimos')
@ApiBearerAuth()
@Controller('emprestimos')
export class EmprestimosController {
  constructor(private readonly emprestimos: EmprestimosService) {}

  @Get()
  @ApiOperation({ summary: 'Empréstimos (gestor de filial: só os do setor dele)' })
  @ApiConsultaZod(filtrosEmprestimosSchema)
  @ApiOkResponse(lista(emprestimoRespostaSchema))
  listar(
    @Query(new ZodPipe(filtrosEmprestimosSchema)) filtros: FiltrosEmprestimos,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.emprestimos.listar(usuario, filtros);
  }

  // rotas fixas antes de /:id
  @Get('veiculos-disponiveis')
  @ApiOperation({ summary: 'Veículos de outros setores para pedir emprestado' })
  @ApiConsultaZod(filtrosDisponiveisSchema)
  @ApiOkResponse(lista(veiculoDisponivelSchema))
  disponiveis(
    @Query(new ZodPipe(filtrosDisponiveisSchema)) filtros: FiltrosDisponiveis,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.emprestimos.disponiveis(usuario, filtros);
  }

  @Get('equipe')
  @ApiOperation({ summary: 'Pessoas ativas do departamento (quem usa / quem faz o checklist)' })
  @ApiConsultaZod(filtrosEquipeSchema)
  equipe(
    @Query(new ZodPipe(filtrosEquipeSchema)) filtros: FiltrosEquipe,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.emprestimos.equipe(usuario, filtros);
  }

  @Get('tarefas')
  @ApiOperation({ summary: 'Checklists de empréstimo designados a quem está logado' })
  @ApiOkResponse(lista(tarefaSchema))
  tarefas(@UsuarioAtual() usuario: Autenticado) {
    return this.emprestimos.tarefas(usuario);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe: checklists de saída e devolução, diferença e histórico' })
  @ApiOkResponse(um(detalheRespostaSchema))
  detalhe(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.emprestimos.detalhe(usuario, id);
  }

  @Post()
  @ApiOperation({ summary: 'Pede um veículo emprestado (gestor do setor destino)' })
  @ApiCorpoZod(criarEmprestimoSchema)
  @ApiOkResponse(um(emprestimoRespostaSchema))
  criar(
    @Body(new ZodPipe(criarEmprestimoSchema)) dados: CriarEmprestimo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.emprestimos.criar(usuario, dados);
  }

  @Post(':id/autorizacao')
  @HttpCode(200)
  @ApiOperation({ summary: 'Gestor de Frota autoriza ou recusa (recusa exige motivo)' })
  @ApiCorpoZod(autorizacaoSchema)
  @ApiOkResponse(um(emprestimoRespostaSchema))
  autorizar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(autorizacaoSchema)) dados: Autorizacao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.emprestimos.autorizar(usuario, id, dados);
  }

  @Post(':id/designacao')
  @HttpCode(200)
  @ApiOperation({ summary: 'Indica quem faz o checklist de saída ou de devolução' })
  @ApiCorpoZod(designacaoSchema)
  @ApiOkResponse(um(emprestimoRespostaSchema))
  designar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(designacaoSchema)) dados: Designacao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.emprestimos.designar(usuario, id, dados);
  }

  @Post(':id/checklist')
  @HttpCode(200)
  @ApiOperation({ summary: 'Checklist de saída ou de devolução (só o executor designado)' })
  @ApiCorpoZod(checklistEmprestimoSchema)
  @ApiOkResponse(um(emprestimoRespostaSchema))
  checklist(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(checklistEmprestimoSchema)) dados: ChecklistEmprestimo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.emprestimos.registrarChecklist(usuario, id, dados);
  }

  @Post(':id/cancelar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancela antes da saída (quem pediu ou o Gestor de Frota)' })
  @ApiOkResponse(um(emprestimoRespostaSchema))
  cancelar(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.emprestimos.cancelar(usuario, id);
  }
}
