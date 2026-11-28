import { Module } from '@nestjs/common';
import { MultasDocumentosController } from './multas-documentos.controller';
import {
  MultasDocumentosRepositorio,
  MultasDocumentosRepositorioDrizzle,
} from './multas-documentos.repositorio';
import { MultasDocumentosService } from './multas-documentos.service';

@Module({
  controllers: [MultasDocumentosController],
  providers: [
    { provide: MultasDocumentosRepositorio, useClass: MultasDocumentosRepositorioDrizzle },
    MultasDocumentosService,
  ],
})
export class MultasDocumentosModule {}
