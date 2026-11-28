import { Module } from '@nestjs/common';
import { ImportacoesController } from './importacoes.controller';
import { ImportacoesRepositorio, ImportacoesRepositorioDrizzle } from './importacoes.repositorio';
import { ImportacoesService } from './importacoes.service';

@Module({
  controllers: [ImportacoesController],
  providers: [
    { provide: ImportacoesRepositorio, useClass: ImportacoesRepositorioDrizzle },
    ImportacoesService,
  ],
})
export class ImportacoesModule {}
