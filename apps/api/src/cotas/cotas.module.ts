import { Module } from '@nestjs/common';
import { CotasController } from './cotas.controller';
import { CotasRepositorio, CotasRepositorioDrizzle } from './cotas.repositorio';
import { CotasService } from './cotas.service';

@Module({
  controllers: [CotasController],
  providers: [{ provide: CotasRepositorio, useClass: CotasRepositorioDrizzle }, CotasService],
})
export class CotasModule {}
