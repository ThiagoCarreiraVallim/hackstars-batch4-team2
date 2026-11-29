import { Module } from '@nestjs/common';
import { ImportacoesController } from './importacoes.controller';
import { ImportacoesRepositorio, ImportacoesRepositorioDrizzle } from './importacoes.repositorio';
import { ImportacoesService } from './importacoes.service';
import { PessoasRepositorio, PessoasRepositorioDrizzle } from './pessoas.repositorio';
import { UnidadesRepositorio, UnidadesRepositorioDrizzle } from './unidades.repositorio';

@Module({
  controllers: [ImportacoesController],
  providers: [
    { provide: ImportacoesRepositorio, useClass: ImportacoesRepositorioDrizzle },
    { provide: PessoasRepositorio, useClass: PessoasRepositorioDrizzle },
    { provide: UnidadesRepositorio, useClass: UnidadesRepositorioDrizzle },
    ImportacoesService,
  ],
})
export class ImportacoesModule {}
