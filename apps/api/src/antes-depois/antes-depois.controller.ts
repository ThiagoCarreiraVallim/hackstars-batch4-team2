import { restringir } from '@frota/auth';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { ExigeEscopo, ExigeFuncao, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import {
  filtrosAntesDepoisSchema,
  indicadoresAntesDepoisSchema,
  type FiltrosAntesDepois,
} from './antes-depois.schema';
import { AntesDepoisService } from './antes-depois.service';

@ApiTags('painel')
@ApiBearerAuth()
@Controller('antes-depois')
export class AntesDepoisController {
  constructor(private readonly antesDepois: AntesDepoisService) {}

  @Get('indicadores')
  @ExigeEscopo('painel:ler')
  @ExigeFuncao('antes_depois')
  @ApiOperation({
    summary: 'Antes x depois (F14): checklists em dia e chamados com responsável e no prazo',
    description: 'Chamados dos últimos 30 dias. Respeita a área da sessão (C4).',
  })
  @ApiConsultaZod(filtrosAntesDepoisSchema)
  @ApiOkResponse(respostaUm(indicadoresAntesDepoisSchema))
  indicadores(
    @Query(new ZodPipe(filtrosAntesDepoisSchema)) filtros: FiltrosAntesDepois,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.antesDepois.indicadores(
      restringir(
        { filialId: filtros.filialId, departamentoId: filtros.departamento },
        escopoDaSessao(usuario),
      ),
    );
  }
}
