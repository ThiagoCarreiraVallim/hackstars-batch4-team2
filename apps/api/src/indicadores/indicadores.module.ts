import { Module } from '@nestjs/common';
import { ESCOPO_INDICADORES, escopoDaSessao } from './escopo.stub';
import { IndicadoresController } from './indicadores.controller';
import { IndicadoresRepositorio, IndicadoresRepositorioDrizzle } from './indicadores.repositorio';
import { IndicadoresService } from './indicadores.service';

@Module({
  controllers: [IndicadoresController],
  providers: [
    { provide: IndicadoresRepositorio, useClass: IndicadoresRepositorioDrizzle },
    { provide: ESCOPO_INDICADORES, useValue: escopoDaSessao },
    IndicadoresService,
  ],
})
export class IndicadoresModule {}
