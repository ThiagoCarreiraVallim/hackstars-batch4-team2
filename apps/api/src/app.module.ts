import { Module, type DynamicModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AcessosModule } from './acessos/acessos.module';
import { AgenteAssinaturasModule } from './agente-assinaturas/agente-assinaturas.module';
import { AgenteIdentidadeModule } from './agente-identidade/agente-identidade.module';
import { AntesDepoisModule } from './antes-depois/antes-depois.module';
import { AssistenteModule } from './assistente/assistente.module';
import { CadastroModule } from './cadastro/cadastro.module';
import { ArmazenamentoModule } from './armazenamento/armazenamento.module';
import { AtendimentosModule } from './atendimentos/atendimentos.module';
import { AbastecimentosModule } from './abastecimentos/abastecimentos.module';
import { AuthModule } from './auth/auth.module';
import { ChecklistVersoesModule } from './checklist-modelos/checklist-versoes.module';
import { ChecklistsModule } from './checklists/checklists.module';
import { ChecklistsIaModule } from './checklists/ia/checklists-ia.module';
import { ChamadosModule } from './chamados/chamados.module';
import { ComprovantesModule } from './comprovantes/comprovantes.module';
import { SnakeCaseInterceptor } from './comum/snake-case.interceptor';
import { ConciliacaoModule } from './conciliacao/conciliacao.module';
import { CondutoresModule } from './condutores/condutores.module';
import { ConsultasAgenteModule } from './consultas-agente/consultas-agente.module';
import { CoreModule, type OpcoesCore } from './core/core.module';
import { CotasModule } from './cotas/cotas.module';
import { EconomiaModule } from './economia/economia.module';
import { EmprestimosModule } from './emprestimos/emprestimos.module';
import { DiretoriaModule } from './diretoria/diretoria.module';
import { EscopoModule } from './escopo/escopo.module';
import { EstruturaModule } from './estrutura/estrutura.module';
import { FechamentosModule } from './fechamentos/fechamentos.module';
import { GestaoUsuariosModule } from './gestao-usuarios/gestao-usuarios.module';
import { ImportacoesModule } from './importacoes/importacoes.module';
import { IndicadoresModule } from './indicadores/indicadores.module';
import { KmRegistrosModule } from './km-registros/km-registros.module';
import { ManutencaoModule } from './manutencao/manutencao.module';
import { McpModule } from './mcp/mcp.module';
import { MetasModule } from './metas/metas.module';
import { MultasDocumentosModule } from './multas-documentos/multas-documentos.module';
import { NotaFrotaModule } from './nota-frota/nota-frota.module';
import { OrcamentosModule } from './orcamentos/orcamentos.module';
import { PainelModule } from './painel/painel.module';
import { PessoasModule } from './pessoas/pessoas.module';
import { PostosModule } from './postos/postos.module';
import { RelatoriosModule } from './relatorios/relatorios.module';
import { RegrasAbastecimentoModule } from './regras-abastecimento/regras-abastecimento.module';
import { SaudeController } from './saude/saude.controller';
import { UtilizacoesModule } from './utilizacoes/utilizacoes.module';
import { VeiculosModule } from './veiculos/veiculos.module';
import { VisoesSalvasModule } from './visoes-salvas/visoes-salvas.module';
import { DashboardsModule } from './dashboards/dashboards.module';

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
        AgenteIdentidadeModule,
        AgenteAssinaturasModule,
        UtilizacoesModule,
        ChecklistsModule,
        ChecklistsIaModule,
        ChecklistVersoesModule,
        GestaoUsuariosModule,
        EstruturaModule,
        EscopoModule,
        CondutoresModule,
        AbastecimentosModule,
        RegrasAbastecimentoModule,
        PainelModule,
        IndicadoresModule,
        RelatoriosModule,
        ImportacoesModule,
        OrcamentosModule,
        ConciliacaoModule,
        FechamentosModule,
        ManutencaoModule,
        MultasDocumentosModule,
        PostosModule,
        AcessosModule,
        CadastroModule,
        CotasModule,
        EconomiaModule,
        MetasModule,
        NotaFrotaModule,
        DiretoriaModule,
        AntesDepoisModule,
        EmprestimosModule,
        VisoesSalvasModule,
        McpModule,
        DashboardsModule,
        AssistenteModule,
      ],
      controllers: [SaudeController],
      providers: [{ provide: APP_INTERCEPTOR, useClass: SnakeCaseInterceptor }],
    };
  }
}
