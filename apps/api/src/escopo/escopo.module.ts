import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EscopoController } from './escopo.controller';
import { EscopoRepositorio, EscopoRepositorioDrizzle } from './escopo.repositorio';
import { EscopoService } from './escopo.service';

/** C4: GET /gestores-filial, GET|PUT /usuarios/:logtoId/departamentos e GET /me/escopo. */
@Module({
  imports: [AuthModule],
  controllers: [EscopoController],
  providers: [{ provide: EscopoRepositorio, useClass: EscopoRepositorioDrizzle }, EscopoService],
})
export class EscopoModule {}
