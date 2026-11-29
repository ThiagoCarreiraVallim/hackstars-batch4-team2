import { Module } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { ChecklistsController, ChecklistsVeiculoController } from './checklists.controller';
import { ChecklistsRepositorio, ChecklistsRepositorioDrizzle } from './checklists.repositorio';
import { ChecklistsService } from './checklists.service';
import { PRIME, criarPrime } from './prime';
import {
  ChecklistSemanalRepositorio,
  ChecklistSemanalRepositorioDrizzle,
} from './semanal/checklist-semanal.repositorio';
import {
  AGENTE,
  ChecklistSemanalService,
  OPCOES_SEMANAL,
  criarAgente,
  opcoesSemanal,
} from './semanal/checklist-semanal.service';
import { ESCOPO, ESCOPO_STUB } from './semanal/escopo.stub';

@Module({
  controllers: [ChecklistsController, ChecklistsVeiculoController],
  providers: [
    { provide: ChecklistsRepositorio, useClass: ChecklistsRepositorioDrizzle },
    { provide: ChecklistSemanalRepositorio, useClass: ChecklistSemanalRepositorioDrizzle },
    { provide: PRIME, useFactory: (c: Config) => criarPrime(c), inject: [CONFIG] },
    { provide: AGENTE, useFactory: (c: Config) => criarAgente(c), inject: [CONFIG] },
    { provide: OPCOES_SEMANAL, useFactory: (c: Config) => opcoesSemanal(c), inject: [CONFIG] },
    { provide: ESCOPO, useValue: ESCOPO_STUB },
    ChecklistSemanalService,
    ChecklistsService,
  ],
})
export class ChecklistsModule {}
