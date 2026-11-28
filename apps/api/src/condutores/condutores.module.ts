import { Module } from '@nestjs/common';
import { CondutoresController } from './condutores.controller';
import { CondutoresRepositorio, CondutoresRepositorioDrizzle } from './condutores.repositorio';
import { CondutoresService } from './condutores.service';

@Module({
  controllers: [CondutoresController],
  providers: [
    { provide: CondutoresRepositorio, useClass: CondutoresRepositorioDrizzle },
    CondutoresService,
  ],
  exports: [CondutoresService],
})
export class CondutoresModule {}
