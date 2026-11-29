import { Body, Controller, Get, Param, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ExigeEscopo,
  ExigeEscopoDaPessoa,
  UsuarioAtual,
  type Autenticado,
} from '../auth/usuario-atual';
import { idPipe } from '../comum/id-pipe';
import { Idempotente } from '../comum/idempotencia.interceptor';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { ChamadosService } from './chamados.service';
import {
  atualizarChamadoSchema,
  categoriaRespostaSchema,
  chamadoRespostaSchema,
  criarChamadoSchema,
  filtrosChamadosSchema,
  type AtualizarChamado,
  type CriarChamado,
  type FiltrosChamados,
} from './chamados.schema';

const chamadoDoc = esquemaOpenApi(chamadoRespostaSchema, 'output');

@ApiTags('chamados')
@ApiBearerAuth()
@Controller('chamados')
// #127: quem abre ou trata chamados (a diretoria não vê chamados); o agente segue com o token de serviço
@ExigeEscopoDaPessoa('chamados:criar', 'chamados:gerir')
export class ChamadosController {
  constructor(private readonly chamados: ChamadosService) {}

  @Get()
  @ApiOperation({
    summary: 'Chamados por etapa, atraso, responsável, filial, departamento, veículo ou OS',
  })
  @ApiConsultaZod(filtrosChamadosSchema)
  @ApiOkResponse({ schema: { type: 'array', items: chamadoDoc } })
  listar(
    @Query(new ZodPipe(filtrosChamadosSchema)) filtros: FiltrosChamados,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.chamados.listar(filtros, usuario);
  }

  @Get('categorias')
  @ApiOperation({ summary: 'Categorias do C5 com prazo, prioridade e evidência obrigatória' })
  @ApiOkResponse({
    schema: { type: 'array', items: esquemaOpenApi(categoriaRespostaSchema, 'output') },
  })
  categorias() {
    return this.chamados.categorias();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chamado com evidências e histórico' })
  @ApiOkResponse({ schema: chamadoDoc })
  detalhe(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.chamados.detalhe(id, usuario);
  }

  @Post()
  @Idempotente()
  @ApiOperation({
    summary:
      'Abre chamado (C5): até 5 evidências em base64 com SHA-256 conferido; `foto` antiga ' +
      'continua aceita. Pelo WhatsApp a foto é obrigatória.',
  })
  @ApiCorpoZod(criarChamadoSchema)
  @ApiOkResponse({ schema: chamadoDoc })
  abrir(
    @Body(new ZodPipe(criarChamadoSchema)) dados: CriarChamado,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.chamados.abrir(dados, usuario);
  }

  @Patch(':id')
  @ExigeEscopo('chamados:gerir')
  @ApiOperation({
    summary: 'Trata, resolve, reabre ou troca o responsável (C5); avisa o autor pelo WhatsApp',
  })
  @ApiCorpoZod(atualizarChamadoSchema)
  @ApiOkResponse({ schema: chamadoDoc })
  atualizar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarChamadoSchema)) dados: AtualizarChamado,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.chamados.atualizar(id, dados, usuario);
  }

  @Get(':id/evidencias/:evidenciaId/arquivo')
  @ApiOperation({ summary: 'Arquivo da evidência (quem gere chamados ou o autor)' })
  async arquivo(
    @Param('id', idPipe) id: string,
    @Param('evidenciaId', idPipe) evidenciaId: string,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    const { conteudo, mimetype, nome } = await this.chamados.arquivoDaEvidencia(
      id,
      evidenciaId,
      usuario,
    );
    return new StreamableFile(conteudo, {
      type: mimetype,
      disposition: `inline; filename="${encodeURIComponent(nome)}"`,
    });
  }
}
