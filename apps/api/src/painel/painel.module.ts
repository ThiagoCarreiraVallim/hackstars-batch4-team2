import { Module } from '@nestjs/common';
import { AbastecimentosModule } from '../abastecimentos/abastecimentos.module';
import { NotaFrotaModule } from '../nota-frota/nota-frota.module';
import { PainelController } from './painel.controller';
import { PainelRepositorio, PainelRepositorioDrizzle } from './painel.repositorio';
import { PainelService } from './painel.service';

@Module({
  imports: [AbastecimentosModule, NotaFrotaModule],
  controllers: [PainelController],
  providers: [{ provide: PainelRepositorio, useClass: PainelRepositorioDrizzle }, PainelService],
})
export class PainelModule {}
