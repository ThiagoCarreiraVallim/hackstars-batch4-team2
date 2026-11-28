import { Module } from '@nestjs/common';
import {
  HistoricoVeiculoController,
  MultasConsultaController,
} from './consultas-agente.controller';
import {
  ConsultasAgenteRepositorio,
  ConsultasAgenteRepositorioDrizzle,
} from './consultas-agente.repositorio';
import { ConsultasAgenteService } from './consultas-agente.service';

@Module({
  controllers: [HistoricoVeiculoController, MultasConsultaController],
  providers: [
    { provide: ConsultasAgenteRepositorio, useClass: ConsultasAgenteRepositorioDrizzle },
    ConsultasAgenteService,
  ],
})
export class ConsultasAgenteModule {}
