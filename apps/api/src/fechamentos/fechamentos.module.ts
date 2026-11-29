import { Module } from '@nestjs/common';
import { FechamentosController } from './fechamentos.controller';
import { FechamentosRepositorio, FechamentosRepositorioDrizzle } from './fechamentos.repositorio';
import { FechamentosService } from './fechamentos.service';

@Module({
  controllers: [FechamentosController],
  providers: [
    { provide: FechamentosRepositorio, useClass: FechamentosRepositorioDrizzle },
    FechamentosService,
  ],
  exports: [FechamentosService],
})
export class FechamentosModule {}
