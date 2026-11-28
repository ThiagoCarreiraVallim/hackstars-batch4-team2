import { Module } from '@nestjs/common';
import { RegrasAbastecimentoController } from './regras-abastecimento.controller';
import {
  RegrasAbastecimentoRepositorio,
  RegrasAbastecimentoRepositorioDrizzle,
} from './regras-abastecimento.repositorio';
import { RegrasAbastecimentoService } from './regras-abastecimento.service';

@Module({
  controllers: [RegrasAbastecimentoController],
  providers: [
    { provide: RegrasAbastecimentoRepositorio, useClass: RegrasAbastecimentoRepositorioDrizzle },
    RegrasAbastecimentoService,
  ],
  exports: [RegrasAbastecimentoService],
})
export class RegrasAbastecimentoModule {}
