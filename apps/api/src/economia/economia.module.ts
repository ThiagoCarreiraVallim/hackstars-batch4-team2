import { Module } from '@nestjs/common';
import { EconomiaController } from './economia.controller';
import { EconomiaRepositorio, EconomiaRepositorioDrizzle } from './economia.repositorio';
import { EconomiaService } from './economia.service';

@Module({
  controllers: [EconomiaController],
  providers: [
    { provide: EconomiaRepositorio, useClass: EconomiaRepositorioDrizzle },
    EconomiaService,
  ],
  exports: [EconomiaService],
})
export class EconomiaModule {}
