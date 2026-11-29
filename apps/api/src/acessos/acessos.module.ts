import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AcessosController } from './acessos.controller';
import { AcessosRepositorio, AcessosRepositorioDrizzle } from './acessos.repositorio';
import { AcessosService } from './acessos.service';
import { EventosLogtoController } from './eventos-logto.controller';

/** Login por celular, reset de senha e webhook do Logto (#56). */
@Module({
  imports: [AuthModule],
  controllers: [AcessosController, EventosLogtoController],
  providers: [{ provide: AcessosRepositorio, useClass: AcessosRepositorioDrizzle }, AcessosService],
  exports: [AcessosService],
})
export class AcessosModule {}
