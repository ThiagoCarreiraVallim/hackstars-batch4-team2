import { Module, type DynamicModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AbastecimentosModule } from './abastecimentos/abastecimentos.module';
import { AuthModule } from './auth/auth.module';
import { SnakeCaseInterceptor } from './comum/snake-case.interceptor';
import { CondutoresModule } from './condutores/condutores.module';
import { CoreModule, type OpcoesCore } from './core/core.module';
import { EstruturaModule } from './estrutura/estrutura.module';
import { ImportacoesModule } from './importacoes/importacoes.module';
import { ManutencaoModule } from './manutencao/manutencao.module';
import { MultasDocumentosModule } from './multas-documentos/multas-documentos.module';
import { OrcamentosModule } from './orcamentos/orcamentos.module';
import { PainelModule } from './painel/painel.module';
import { RegrasAbastecimentoModule } from './regras-abastecimento/regras-abastecimento.module';
import { SaudeController } from './saude/saude.controller';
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
        EstruturaModule,
        CondutoresModule,
        AbastecimentosModule,
        RegrasAbastecimentoModule,
        PainelModule,
        ImportacoesModule,
        OrcamentosModule,
        ManutencaoModule,
        MultasDocumentosModule,
      ],
      controllers: [SaudeController],
      providers: [{ provide: APP_INTERCEPTOR, useClass: SnakeCaseInterceptor }],
    };
  }
}
