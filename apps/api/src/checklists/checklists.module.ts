import type { Db } from '@frota/db';
import { Module } from '@nestjs/common';
import { ChamadosModule } from '../chamados/chamados.module';
import type { Config } from '../config/config';
import { CONFIG, DB } from '../core/tokens';
import { ChecklistKmController } from './checklist-km.controller';
import { ChecklistKmRepositorio, ChecklistKmRepositorioDrizzle } from './checklist-km.repositorio';
import { ChecklistKmService } from './checklist-km.service';
import { ChecklistModelosController } from './checklist-modelos.controller';
import {
  ChecklistModelosRepositorio,
  ChecklistModelosRepositorioDrizzle,
} from './checklist-modelos.repositorio';
import { ChecklistsController, ChecklistsVeiculoController } from './checklists.controller';
import { ChecklistsRepositorio, ChecklistsRepositorioDrizzle } from './checklists.repositorio';
import { ChecklistsService } from './checklists.service';
import { ChecklistsIaModule } from './ia/checklists-ia.module';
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
import { ESCOPO, criarEscopo } from './semanal/escopo';

@Module({
  imports: [ChamadosModule, ChecklistsIaModule],
  controllers: [
    ChecklistsController,
    ChecklistsVeiculoController,
    ChecklistModelosController,
    ChecklistKmController,
  ],
  providers: [
    { provide: ChecklistsRepositorio, useClass: ChecklistsRepositorioDrizzle },
    { provide: ChecklistSemanalRepositorio, useClass: ChecklistSemanalRepositorioDrizzle },
    { provide: ChecklistModelosRepositorio, useClass: ChecklistModelosRepositorioDrizzle },
    { provide: ChecklistKmRepositorio, useClass: ChecklistKmRepositorioDrizzle },
    { provide: PRIME, useFactory: (c: Config) => criarPrime(c), inject: [CONFIG] },
    { provide: AGENTE, useFactory: (c: Config) => criarAgente(c), inject: [CONFIG] },
    { provide: OPCOES_SEMANAL, useFactory: (c: Config) => opcoesSemanal(c), inject: [CONFIG] },
    { provide: ESCOPO, useFactory: (db: Db) => criarEscopo(db), inject: [DB] },
    ChecklistSemanalService,
    ChecklistsService,
    ChecklistKmService,
  ],
  // F01 (#45): o empréstimo grava o checklist de saída/devolução por aqui
  exports: [ChecklistsService, ChecklistModelosRepositorio, ChecklistSemanalService],
})
export class ChecklistsModule {}
