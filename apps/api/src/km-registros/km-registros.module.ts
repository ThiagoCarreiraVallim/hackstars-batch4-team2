import { Module } from '@nestjs/common';
import { KmRegistrosController } from './km-registros.controller';
import { KmRegistrosRepositorio, KmRegistrosRepositorioDrizzle } from './km-registros.repositorio';
import { KmRegistrosService } from './km-registros.service';

@Module({
  controllers: [KmRegistrosController],
  providers: [
    { provide: KmRegistrosRepositorio, useClass: KmRegistrosRepositorioDrizzle },
    KmRegistrosService,
  ],
})
export class KmRegistrosModule {}
