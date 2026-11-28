import { Module } from '@nestjs/common';
import { VeiculosModule } from '../veiculos/veiculos.module';
import { EstruturaController } from './estrutura.controller';
import { EstruturaRepositorio, EstruturaRepositorioDrizzle } from './estrutura.repositorio';
import { EstruturaService } from './estrutura.service';

@Module({
  imports: [VeiculosModule],
  controllers: [EstruturaController],
  providers: [
    { provide: EstruturaRepositorio, useClass: EstruturaRepositorioDrizzle },
    EstruturaService,
  ],
  exports: [EstruturaService],
})
export class EstruturaModule {}
