import { Module } from '@nestjs/common';
import { OrcamentosController } from './orcamentos.controller';
import { OrcamentosRepositorio, OrcamentosRepositorioDrizzle } from './orcamentos.repositorio';
import { OrcamentosService } from './orcamentos.service';

@Module({
  controllers: [OrcamentosController],
  providers: [
    { provide: OrcamentosRepositorio, useClass: OrcamentosRepositorioDrizzle },
    OrcamentosService,
  ],
})
export class OrcamentosModule {}
