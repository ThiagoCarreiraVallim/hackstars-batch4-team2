import { Module } from '@nestjs/common';
import { ComprovantesController } from './comprovantes.controller';
import {
  ComprovantesRepositorio,
  ComprovantesRepositorioDrizzle,
} from './comprovantes.repositorio';
import { ComprovantesService } from './comprovantes.service';

@Module({
  controllers: [ComprovantesController],
  providers: [
    { provide: ComprovantesRepositorio, useClass: ComprovantesRepositorioDrizzle },
    ComprovantesService,
  ],
})
export class ComprovantesModule {}
