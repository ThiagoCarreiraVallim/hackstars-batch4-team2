import { Module } from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import { IndicadoresController } from './indicadores.controller';
import { IndicadoresRepositorio, IndicadoresRepositorioDrizzle } from './indicadores.repositorio';
import { ESCOPO_INDICADORES, IndicadoresService } from './indicadores.service';

@Module({
  controllers: [IndicadoresController],
  providers: [
    { provide: IndicadoresRepositorio, useClass: IndicadoresRepositorioDrizzle },
    { provide: ESCOPO_INDICADORES, useValue: escopoDaSessao },
    IndicadoresService,
  ],
  exports: [IndicadoresService],
})
export class IndicadoresModule {}
