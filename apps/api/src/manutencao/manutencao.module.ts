import { Module } from '@nestjs/common';
import { ManutencaoController } from './manutencao.controller';
import { ManutencaoRepositorio, ManutencaoRepositorioDrizzle } from './manutencao.repositorio';
import { ManutencaoService } from './manutencao.service';

@Module({
  controllers: [ManutencaoController],
  providers: [
    { provide: ManutencaoRepositorio, useClass: ManutencaoRepositorioDrizzle },
    ManutencaoService,
  ],
})
export class ManutencaoModule {}
