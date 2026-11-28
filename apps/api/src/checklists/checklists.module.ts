import { Module } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { ChecklistsController, ChecklistsVeiculoController } from './checklists.controller';
import { ChecklistsRepositorio, ChecklistsRepositorioDrizzle } from './checklists.repositorio';
import { ChecklistsService } from './checklists.service';
import { PRIME, criarPrime } from './prime';

@Module({
  controllers: [ChecklistsController, ChecklistsVeiculoController],
  providers: [
    { provide: ChecklistsRepositorio, useClass: ChecklistsRepositorioDrizzle },
    { provide: PRIME, useFactory: (c: Config) => criarPrime(c), inject: [CONFIG] },
    ChecklistsService,
  ],
})
export class ChecklistsModule {}
