import { Controller, Get, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ChecklistModelosRepositorio } from './checklist-modelos.repositorio';

@ApiTags('checklists')
@ApiBearerAuth()
@Controller('checklist-modelos')
export class ChecklistModelosController {
  constructor(private readonly modelos: ChecklistModelosRepositorio) {}

  @Get('vigente')
  @ApiOperation({
    summary: 'Modelo de checklist vigente (fotos, perguntas Sim/Não e itens OK/NOK)',
    description: 'O obrigatório ativo mais recente. 404 = não há modelo ativo.',
  })
  async vigente() {
    const modelo = await this.modelos.vigente();
    if (!modelo) throw new NotFoundException('Não há modelo de checklist ativo.');
    return modelo;
  }
}
