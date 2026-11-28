import { Module } from '@nestjs/common';
import { VeiculosController } from './veiculos.controller';
import { VeiculosRepositorio, VeiculosRepositorioDrizzle } from './veiculos.repositorio';
import { VeiculosService } from './veiculos.service';

@Module({
  controllers: [VeiculosController],
  providers: [
    { provide: VeiculosRepositorio, useClass: VeiculosRepositorioDrizzle },
    VeiculosService,
  ],
  exports: [VeiculosService],
})
export class VeiculosModule {}
