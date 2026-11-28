import { Module } from '@nestjs/common';
import { PossesController, UtilizacoesController } from './utilizacoes.controller';
import { UtilizacoesRepositorio, UtilizacoesRepositorioDrizzle } from './utilizacoes.repositorio';
import { UtilizacoesService } from './utilizacoes.service';

@Module({
  controllers: [UtilizacoesController, PossesController],
  providers: [
    { provide: UtilizacoesRepositorio, useClass: UtilizacoesRepositorioDrizzle },
    UtilizacoesService,
  ],
})
export class UtilizacoesModule {}
