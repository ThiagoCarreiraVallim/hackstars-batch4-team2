import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import {
  atualizarDashboardSchema,
  atualizarWidgetSchema,
  criarDashboardSchema,
  filtrosDashboardSchema,
  fixarSchema,
  posicoesSchema,
  widgetNovoSchema,
  type AtualizarDashboard,
  type AtualizarWidget,
  type CriarDashboard,
  type Fixar,
  type Posicoes,
} from './dashboards.schema';
import { DashboardsService } from './dashboards.service';
import type { FiltrosDashboard, WidgetNovo } from '@frota/domain';

const id = () => new ZodPipe(z.uuid());

/** Papel e dono conferidos no service. Sessão do Logto ou token delegado (agente). */
@ApiTags('dashboards')
@ApiBearerAuth()
@Controller('dashboards')
export class DashboardsController {
  constructor(private readonly dashboards: DashboardsService) {}

  @Get()
  @ApiOperation({ summary: 'Dashboards próprios e os compartilhados com o papel de quem chama' })
  listar(@UsuarioAtual() usuario: Autenticado) {
    return this.dashboards.listar(usuario);
  }

  @Post()
  @ApiOperation({ summary: 'Cria um dashboard (nome único por pessoa), já com widgets se vierem' })
  @ApiCorpoZod(criarDashboardSchema)
  criar(
    @Body(new ZodPipe(criarDashboardSchema)) dados: CriarDashboard,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.dashboards.criar(dados, usuario);
  }

  @Post('fixar')
  @ApiOperation({
    summary:
      'Fixa uma consulta no painel: no dashboard indicado, senão no próprio mais recente, senão num novo',
  })
  @ApiCorpoZod(fixarSchema)
  fixar(@Body(new ZodPipe(fixarSchema)) dados: Fixar, @UsuarioAtual() usuario: Autenticado) {
    return this.dashboards.fixar(dados, usuario);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Um dashboard visível, com os widgets (a consulta, sem o resultado)' })
  obter(@Param('id', id()) dashboardId: string, @UsuarioAtual() usuario: Autenticado) {
    return this.dashboards.obter(dashboardId, usuario);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Renomeia ou muda com quem compartilhar (só o dono)' })
  @ApiCorpoZod(atualizarDashboardSchema)
  atualizar(
    @Param('id', id()) dashboardId: string,
    @Body(new ZodPipe(atualizarDashboardSchema)) dados: AtualizarDashboard,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.dashboards.atualizar(dashboardId, dados, usuario);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Apaga o dashboard e os widgets (só o dono)' })
  async apagar(
    @Param('id', id()) dashboardId: string,
    @UsuarioAtual() usuario: Autenticado,
  ): Promise<void> {
    await this.dashboards.apagar(dashboardId, usuario);
  }

  /**
   * Fora do SnakeCaseInterceptor (`@Res()`): o artefato vai como no `structuredContent` do /mcp e
   * no evento `artifact` do chat, e a tela usa o mesmo desenho do assistente.
   */
  @Get(':id/dados')
  @ApiOperation({
    summary:
      'Roda as consultas dos widgets agora, com o acesso de quem vê e os filtros da tela (20 por minuto)',
  })
  @ApiConsultaZod(filtrosDashboardSchema)
  async dados(
    @Param('id', id()) dashboardId: string,
    @Query(new ZodPipe(filtrosDashboardSchema)) filtros: FiltrosDashboard,
    @UsuarioAtual() usuario: Autenticado,
    @Res() res: Response,
  ): Promise<void> {
    const d = await this.dashboards.dados(dashboardId, filtros, usuario);
    res.status(200).json({
      dashboard_id: d.dashboardId,
      gerado_em: d.geradoEm.toISOString(),
      widgets: d.widgets,
    });
  }

  @Post(':id/widgets')
  @ApiOperation({ summary: 'Acrescenta um widget (consulta do /mcp que a pessoa pode usar)' })
  @ApiCorpoZod(widgetNovoSchema)
  adicionarWidget(
    @Param('id', id()) dashboardId: string,
    @Body(new ZodPipe(widgetNovoSchema)) dados: WidgetNovo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.dashboards.adicionarWidget(dashboardId, dados, usuario);
  }

  @Put(':id/widgets/posicoes')
  @ApiOperation({ summary: 'Grava a grade depois de arrastar ou redimensionar (só o dono)' })
  @ApiCorpoZod(posicoesSchema)
  salvarPosicoes(
    @Param('id', id()) dashboardId: string,
    @Body(new ZodPipe(posicoesSchema)) dados: Posicoes,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.dashboards.salvarPosicoes(dashboardId, dados, usuario);
  }

  @Patch(':id/widgets/:widgetId')
  @ApiOperation({ summary: 'Muda o título ou a posição de um widget (só o dono)' })
  @ApiCorpoZod(atualizarWidgetSchema)
  atualizarWidget(
    @Param('id', id()) dashboardId: string,
    @Param('widgetId', id()) widgetId: string,
    @Body(new ZodPipe(atualizarWidgetSchema)) dados: AtualizarWidget,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.dashboards.atualizarWidget(dashboardId, widgetId, dados, usuario);
  }

  @Delete(':id/widgets/:widgetId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove um widget (só o dono)' })
  async apagarWidget(
    @Param('id', id()) dashboardId: string,
    @Param('widgetId', id()) widgetId: string,
    @UsuarioAtual() usuario: Autenticado,
  ): Promise<void> {
    await this.dashboards.apagarWidget(dashboardId, widgetId, usuario);
  }
}
