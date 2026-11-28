import { Module, type DynamicModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ArmazenamentoModule } from './armazenamento/armazenamento.module';
import { AtendimentosModule } from './atendimentos/atendimentos.module';
import { AuthModule } from './auth/auth.module';
import { ChecklistsModule } from './checklists/checklists.module';
import { ChamadosModule } from './chamados/chamados.module';
import { ComprovantesModule } from './comprovantes/comprovantes.module';
import { SnakeCaseInterceptor } from './comum/snake-case.interceptor';
import { ConsultasAgenteModule } from './consultas-agente/consultas-agente.module';
import { CoreModule, type OpcoesCore } from './core/core.module';
import { GestaoUsuariosModule } from './gestao-usuarios/gestao-usuarios.module';
import { KmRegistrosModule } from './km-registros/km-registros.module';
import { PessoasModule } from './pessoas/pessoas.module';
import { SaudeController } from './saude/saude.controller';
import { UtilizacoesModule } from './utilizacoes/utilizacoes.module';
import { VeiculosModule } from './veiculos/veiculos.module';

/** Módulo raiz. Módulo novo: importe aqui (um por recurso, como VeiculosModule). */
@Module({})
export class AppModule {
  static forRoot(opcoes: OpcoesCore): DynamicModule {
    return {
      module: AppModule,
      imports: [
        CoreModule.forRoot(opcoes),
        AuthModule,
        VeiculosModule,
        ArmazenamentoModule,
        PessoasModule,
        AtendimentosModule,
        ChamadosModule,
        KmRegistrosModule,
        ComprovantesModule,
        ConsultasAgenteModule,
        UtilizacoesModule,
        ChecklistsModule,
        GestaoUsuariosModule,
      ],
      controllers: [SaudeController],
      providers: [{ provide: APP_INTERCEPTOR, useClass: SnakeCaseInterceptor }],
    };
  }
}
