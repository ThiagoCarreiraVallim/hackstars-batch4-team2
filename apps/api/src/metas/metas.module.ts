import { Module } from '@nestjs/common';
import { AbastecimentosModule } from '../abastecimentos/abastecimentos.module';
import { GastosDiretoDoBanco } from './gastos-direto';
import { FonteGastos } from './gastos.port';
import { MetasController } from './metas.controller';
import { MetasRepositorio, MetasRepositorioDrizzle } from './metas.repositorio';
import { MetasService } from './metas.service';

@Module({
  imports: [AbastecimentosModule],
  controllers: [MetasController],
  providers: [
    { provide: MetasRepositorio, useClass: MetasRepositorioDrizzle },
    // TODO(C3): trocar pelo adaptador do serviço de /indicadores/gastos
    { provide: FonteGastos, useClass: GastosDiretoDoBanco },
    MetasService,
  ],
  exports: [MetasService, MetasRepositorio, FonteGastos],
})
export class MetasModule {}
