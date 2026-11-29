import { Module } from '@nestjs/common';
import { AntesDepoisController } from './antes-depois.controller';
import { AntesDepoisRepositorio, AntesDepoisRepositorioDrizzle } from './antes-depois.repositorio';
import { AntesDepoisService } from './antes-depois.service';

@Module({
  controllers: [AntesDepoisController],
  providers: [
    { provide: AntesDepoisRepositorio, useClass: AntesDepoisRepositorioDrizzle },
    AntesDepoisService,
  ],
})
export class AntesDepoisModule {}
