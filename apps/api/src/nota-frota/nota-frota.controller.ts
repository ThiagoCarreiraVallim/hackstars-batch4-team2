import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { NotaFrotaService } from './nota-frota.service';
import { filtrosNotaSchema, type FiltrosNota } from './nota-frota.schema';

@ApiTags('painel')
@ApiBearerAuth()
@Controller('painel')
export class NotaFrotaController {
  constructor(private readonly notas: NotaFrotaService) {}

  @Get('nota-frota')
  @ExigeEscopo('painel:ler')
  @ApiOperation({
    summary:
      'Nota da Frota (0 a 100): checklists em dia 30, chamados no prazo 30, cadastros completos 20, chamados com responsável 20; por filial, empresa ou mês',
  })
  @ApiConsultaZod(filtrosNotaSchema)
  nota(
    @Query(new ZodPipe(filtrosNotaSchema)) filtros: FiltrosNota,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.notas.nota(filtros, usuario);
  }
}
