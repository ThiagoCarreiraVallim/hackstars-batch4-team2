import { describe, expect, it } from 'vitest';
import { configTeste } from './__fixtures__/config';
import { AgenteAssinaturasModule } from './agente-assinaturas/agente-assinaturas.module';
import { AppModule } from './app.module';
import { AssistenteModule } from './assistente/assistente.module';
import { AuthModule } from './auth/auth.module';
import { DashboardsModule } from './dashboards/dashboards.module';
import { DiretoriaModule } from './diretoria/diretoria.module';
import { EmprestimosModule } from './emprestimos/emprestimos.module';
import { GestaoUsuariosModule } from './gestao-usuarios/gestao-usuarios.module';
import { ImportacoesModule } from './importacoes/importacoes.module';
import { MetasModule } from './metas/metas.module';
import { NotaFrotaModule } from './nota-frota/nota-frota.module';
import { PainelModule } from './painel/painel.module';
import { SaudeController } from './saude/saude.controller';
import { VeiculosModule } from './veiculos/veiculos.module';
import { VisoesSalvasModule } from './visoes-salvas/visoes-salvas.module';

describe('AppModule', () => {
  it('registra core, auth, veiculos e o health check', () => {
    const modulo = AppModule.forRoot({ config: configTeste() });
    expect(modulo.imports).toEqual(
      expect.arrayContaining([AuthModule, VeiculosModule, PainelModule, ImportacoesModule]),
    );
    expect(modulo.imports).toContain(GestaoUsuariosModule);
    expect(modulo.imports).toEqual(
      expect.arrayContaining([
        MetasModule,
        NotaFrotaModule,
        DiretoriaModule,
        EmprestimosModule,
        VisoesSalvasModule,
        AssistenteModule,
        AgenteAssinaturasModule,
        DashboardsModule,
      ]),
    );
    expect(modulo.controllers).toEqual([SaudeController]);
  });
});
