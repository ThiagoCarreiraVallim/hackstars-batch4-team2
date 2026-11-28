import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { Idempotente } from '../comum/idempotencia.interceptor';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { idPipe } from '../comum/id-pipe';
import { AtendimentosService } from './atendimentos.service';
import {
  atendimentoDetalheSchema,
  atendimentoRespostaSchema,
  atualizarAtendimentoSchema,
  criarAtendimentoSchema,
  filtrosAtendimentosSchema,
  type AtualizarAtendimento,
  type CriarAtendimento,
  type FiltrosAtendimentos,
} from './atendimentos.schema';

const atendimentoDoc = esquemaOpenApi(atendimentoRespostaSchema, 'output');

@ApiTags('atendimentos')
@ApiBearerAuth()
@Controller('atendimentos')
export class AtendimentosController {
  constructor(private readonly atendimentos: AtendimentosService) {}

  @Get()
  @ApiOperation({ summary: 'OS de atendimento (gestão), da mais recente para a mais antiga' })
  @ApiConsultaZod(filtrosAtendimentosSchema)
  @ApiOkResponse({ schema: { type: 'array', items: atendimentoDoc } })
  listar(@Query(new ZodPipe(filtrosAtendimentosSchema)) filtros: FiltrosAtendimentos) {
    return this.atendimentos.listar(filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe da OS com o que foi gravado nela' })
  @ApiOkResponse({ schema: esquemaOpenApi(atendimentoDetalheSchema, 'output') })
  detalhe(@Param('id', idPipe) id: string) {
    return this.atendimentos.detalhe(id);
  }

  @Post()
  @Idempotente()
  @ApiOperation({
    summary: 'Abre a OS do atendimento (código OS-AAAAMMDD-NNNN)',
    description: 'O agente abre em silêncio na 1ª mensagem. Mesma Idempotency-Key = mesma OS.',
  })
  @ApiCorpoZod(criarAtendimentoSchema)
  @ApiOkResponse({ schema: atendimentoDoc })
  abrir(
    @Body(new ZodPipe(criarAtendimentoSchema)) dados: CriarAtendimento,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.atendimentos.abrir(dados, atorId(usuario));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza situação, prioridade, resumo... da OS' })
  @ApiCorpoZod(atualizarAtendimentoSchema)
  @ApiOkResponse({ schema: atendimentoDoc })
  atualizar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarAtendimentoSchema)) dados: AtualizarAtendimento,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.atendimentos.atualizar(id, dados, atorId(usuario));
  }
}
