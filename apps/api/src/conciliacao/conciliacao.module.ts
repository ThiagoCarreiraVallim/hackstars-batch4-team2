import { Module } from '@nestjs/common';
import { ConciliacaoController } from './conciliacao.controller';
import { ConciliacaoRepositorio, ConciliacaoRepositorioDrizzle } from './conciliacao.repositorio';
import { ConciliacaoService } from './conciliacao.service';

@Module({
  controllers: [ConciliacaoController],
  providers: [
    { provide: ConciliacaoRepositorio, useClass: ConciliacaoRepositorioDrizzle },
    ConciliacaoService,
  ],
  exports: [ConciliacaoService],
})
export class ConciliacaoModule {}
