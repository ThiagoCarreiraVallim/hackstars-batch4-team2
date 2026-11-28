import { Module } from '@nestjs/common';
import { AtendimentosController } from './atendimentos.controller';
import {
  AtendimentosRepositorio,
  AtendimentosRepositorioDrizzle,
} from './atendimentos.repositorio';
import { AtendimentosService } from './atendimentos.service';

@Module({
  controllers: [AtendimentosController],
  providers: [
    { provide: AtendimentosRepositorio, useClass: AtendimentosRepositorioDrizzle },
    AtendimentosService,
  ],
  exports: [AtendimentosService],
})
export class AtendimentosModule {}
