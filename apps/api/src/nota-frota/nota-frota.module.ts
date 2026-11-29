import { Module } from '@nestjs/common';
import { MetasModule } from '../metas/metas.module';
import { NotaFrotaController } from './nota-frota.controller';
import { NotaFrotaRepositorio, NotaFrotaRepositorioDrizzle } from './nota-frota.repositorio';
import { NotaFrotaService } from './nota-frota.service';

@Module({
  imports: [MetasModule],
  controllers: [NotaFrotaController],
  providers: [
    { provide: NotaFrotaRepositorio, useClass: NotaFrotaRepositorioDrizzle },
    NotaFrotaService,
  ],
  exports: [NotaFrotaService],
})
export class NotaFrotaModule {}
