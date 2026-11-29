import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { LogtoManagement } from './logto-management';
import { TokenDelegadoService } from './token-delegado.service';
import { UsuariosRepositorio, UsuariosRepositorioDrizzle } from './usuarios.repositorio';
import { UsuariosService } from './usuarios.service';
import { VERIFICADOR, criarVerificador } from './verificador';

@Module({
  controllers: [AuthController],
  providers: [
    { provide: UsuariosRepositorio, useClass: UsuariosRepositorioDrizzle },
    {
      provide: LogtoManagement,
      useFactory: (c: Config) => new LogtoManagement(c),
      inject: [CONFIG],
    },
    { provide: VERIFICADOR, useFactory: criarVerificador, inject: [CONFIG] },
    UsuariosService,
    TokenDelegadoService,
    AuthGuard,
    { provide: APP_GUARD, useExisting: AuthGuard },
  ],
  exports: [UsuariosService, LogtoManagement],
})
export class AuthModule {}
