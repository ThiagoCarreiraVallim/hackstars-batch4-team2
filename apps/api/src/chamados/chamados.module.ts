import { Module } from '@nestjs/common';
import { ChamadosController } from './chamados.controller';
import { ChamadosRepositorio, ChamadosRepositorioDrizzle } from './chamados.repositorio';
import { ChamadosService } from './chamados.service';

@Module({
  controllers: [ChamadosController],
  providers: [
    { provide: ChamadosRepositorio, useClass: ChamadosRepositorioDrizzle },
    ChamadosService,
  ],
  exports: [ChamadosService],
})
export class ChamadosModule {}
