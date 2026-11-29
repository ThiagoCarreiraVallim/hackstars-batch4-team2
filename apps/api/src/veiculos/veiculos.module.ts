import { Module } from '@nestjs/common';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { CrlvService } from './crlv.service';
import { FichaVeiculoController, IntervalosRevisaoController } from './ficha.controller';
import { FichaVeiculoRepositorio, FichaVeiculoRepositorioDrizzle } from './ficha.repositorio';
import { FichaVeiculoService } from './ficha.service';
import { VeiculosController } from './veiculos.controller';
import { VeiculosRepositorio, VeiculosRepositorioDrizzle } from './veiculos.repositorio';
import { VeiculosService } from './veiculos.service';

@Module({
  // storage do CRLV (global no app; importado aqui para quem compila só este módulo)
  imports: [ArmazenamentoModule],
  // FichaVeiculoController antes: GET /veiculos/gestao não pode cair em GET /veiculos/:id
  controllers: [FichaVeiculoController, VeiculosController, IntervalosRevisaoController],
  providers: [
    { provide: VeiculosRepositorio, useClass: VeiculosRepositorioDrizzle },
    { provide: FichaVeiculoRepositorio, useClass: FichaVeiculoRepositorioDrizzle },
    VeiculosService,
    FichaVeiculoService,
    CrlvService,
  ],
  exports: [VeiculosService, FichaVeiculoService],
})
export class VeiculosModule {}
