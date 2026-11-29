import { Module } from '@nestjs/common';
import { AbastecimentosModule } from '../abastecimentos/abastecimentos.module';
import { ESCOPO_INDICADORES, escopoDaSessao } from '../indicadores/escopo.stub';
import {
  IndicadoresRepositorio,
  IndicadoresRepositorioDrizzle,
} from '../indicadores/indicadores.repositorio';
import { IndicadoresService } from '../indicadores/indicadores.service';
import { GastosDoIndicadores } from './gastos-c3.adapter';
import { FonteGastos } from './gastos.port';
import { MetasController } from './metas.controller';
import { MetasRepositorio, MetasRepositorioDrizzle } from './metas.repositorio';
import { MetasService } from './metas.service';

@Module({
  imports: [AbastecimentosModule],
  controllers: [MetasController],
  providers: [
    { provide: MetasRepositorio, useClass: MetasRepositorioDrizzle },
    // C3 em processo (o IndicadoresModule não exporta o service; monta-se aqui a mesma peça)
    { provide: IndicadoresRepositorio, useClass: IndicadoresRepositorioDrizzle },
    { provide: ESCOPO_INDICADORES, useValue: escopoDaSessao },
    IndicadoresService,
    { provide: FonteGastos, useClass: GastosDoIndicadores },
    MetasService,
  ],
  exports: [MetasService, MetasRepositorio, FonteGastos],
})
export class MetasModule {}
