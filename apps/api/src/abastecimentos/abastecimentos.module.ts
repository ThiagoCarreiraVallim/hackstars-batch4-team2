import { Module } from '@nestjs/common';
import { AbastecimentosController } from './abastecimentos.controller';
import {
  AbastecimentosRepositorio,
  AbastecimentosRepositorioDrizzle,
} from './abastecimentos.repositorio';
import { AbastecimentosService } from './abastecimentos.service';

@Module({
  controllers: [AbastecimentosController],
  providers: [
    { provide: AbastecimentosRepositorio, useClass: AbastecimentosRepositorioDrizzle },
    AbastecimentosService,
  ],
  exports: [AbastecimentosService],
})
export class AbastecimentosModule {}
