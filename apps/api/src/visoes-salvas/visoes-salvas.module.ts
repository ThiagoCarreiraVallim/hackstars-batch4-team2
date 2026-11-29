import { Module } from '@nestjs/common';
import { VisoesSalvasController } from './visoes-salvas.controller';
import {
  VisoesSalvasRepositorio,
  VisoesSalvasRepositorioDrizzle,
} from './visoes-salvas.repositorio';
import { VisoesSalvasService } from './visoes-salvas.service';

@Module({
  controllers: [VisoesSalvasController],
  providers: [
    { provide: VisoesSalvasRepositorio, useClass: VisoesSalvasRepositorioDrizzle },
    VisoesSalvasService,
  ],
})
export class VisoesSalvasModule {}
