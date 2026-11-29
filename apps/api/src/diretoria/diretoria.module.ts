import { Module } from '@nestjs/common';
import { MetasModule } from '../metas/metas.module';
import { NotaFrotaModule } from '../nota-frota/nota-frota.module';
import { DiretoriaController } from './diretoria.controller';
import { DiretoriaService } from './diretoria.service';

@Module({
  imports: [MetasModule, NotaFrotaModule],
  controllers: [DiretoriaController],
  providers: [DiretoriaService],
  exports: [DiretoriaService],
})
export class DiretoriaModule {}
