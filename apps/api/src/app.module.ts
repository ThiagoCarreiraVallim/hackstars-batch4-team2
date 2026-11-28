import { Module, type DynamicModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { SnakeCaseInterceptor } from './comum/snake-case.interceptor';
import { CoreModule, type OpcoesCore } from './core/core.module';
import { GestaoUsuariosModule } from './gestao-usuarios/gestao-usuarios.module';
import { SaudeController } from './saude/saude.controller';
import { VeiculosModule } from './veiculos/veiculos.module';

/** Módulo raiz. Módulo novo: importe aqui (um por recurso, como VeiculosModule). */
@Module({})
export class AppModule {
  static forRoot(opcoes: OpcoesCore): DynamicModule {
    return {
      module: AppModule,
      imports: [CoreModule.forRoot(opcoes), AuthModule, VeiculosModule, GestaoUsuariosModule],
      controllers: [SaudeController],
      providers: [{ provide: APP_INTERCEPTOR, useClass: SnakeCaseInterceptor }],
    };
  }
}
