import { Module } from '@nestjs/common';
import { ChecklistVersoesController } from './checklist-versoes.controller';
import {
  ChecklistVersoesRepositorio,
  ChecklistVersoesRepositorioDrizzle,
} from './checklist-versoes.repositorio';
import { ChecklistVersoesService } from './checklist-versoes.service';

/** F14: o gestor de frota edita o checklist; cada gravação vira uma versão nova. */
@Module({
  controllers: [ChecklistVersoesController],
  providers: [
    { provide: ChecklistVersoesRepositorio, useClass: ChecklistVersoesRepositorioDrizzle },
    ChecklistVersoesService,
  ],
})
export class ChecklistVersoesModule {}
