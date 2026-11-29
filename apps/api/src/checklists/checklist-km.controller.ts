import { Body, Controller, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { idPipe } from '../comum/id-pipe';
import { ApiCorpoZod, ZodPipe } from '../comum/zod';
import { ChecklistKmService, corrigirKmSchema, type CorrigirKm } from './checklist-km.service';

@ApiTags('checklists')
@ApiBearerAuth()
@Controller('checklists')
export class ChecklistKmController {
  constructor(private readonly km: ChecklistKmService) {}

  @Patch(':id/km')
  @ApiOperation({
    summary: 'Corrige o km do checklist (escolha entre o lido pela IA e o digitado)',
    description:
      'Quem fez o checklist, até 2 h depois; ou checklists:ler + veiculos:editar. ' +
      '409 fora do prazo. Grava registros_km e audita checklist.km_corrigido.',
  })
  @ApiCorpoZod(corrigirKmSchema)
  corrigir(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(corrigirKmSchema)) dados: CorrigirKm,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.km.corrigir(id, dados, usuario);
  }
}
