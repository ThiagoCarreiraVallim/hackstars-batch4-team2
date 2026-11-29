import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EscopoController } from './escopo.controller';
import { EscopoRepositorio, EscopoRepositorioDrizzle } from './escopo.repositorio';
import { EscopoService } from './escopo.service';

/** Setores do gestor de filial (`usuario_departamentos`) e `GET /me/escopo` (contrato C4). */
@Module({
  imports: [AuthModule],
  controllers: [EscopoController],
  providers: [{ provide: EscopoRepositorio, useClass: EscopoRepositorioDrizzle }, EscopoService],
})
export class EscopoModule {}
