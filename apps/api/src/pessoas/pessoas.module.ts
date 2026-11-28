import { Module } from '@nestjs/common';
import { PessoasController } from './pessoas.controller';
import { PessoasRepositorio, PessoasRepositorioDrizzle } from './pessoas.repositorio';
import { PessoasService } from './pessoas.service';

@Module({
  controllers: [PessoasController],
  providers: [{ provide: PessoasRepositorio, useClass: PessoasRepositorioDrizzle }, PessoasService],
  exports: [PessoasService],
})
export class PessoasModule {}
