import { Module } from '@nestjs/common';
import { AbastecimentosModule } from '../abastecimentos/abastecimentos.module';
import { AbastecimentosService } from '../abastecimentos/abastecimentos.service';
import { ArquivosTemporariosService } from '../armazenamento/arquivos-temporarios';
import { ChamadosModule } from '../chamados/chamados.module';
import { ChamadosService } from '../chamados/chamados.service';
import { ChecklistsModule } from '../checklists/checklists.module';
import { ChecklistSemanalService } from '../checklists/semanal/checklist-semanal.service';
import { ConciliacaoModule } from '../conciliacao/conciliacao.module';
import { ConciliacaoService } from '../conciliacao/conciliacao.service';
import { AuditoriaService } from '../core/auditoria.service';
import { DiretoriaModule } from '../diretoria/diretoria.module';
import { DiretoriaService } from '../diretoria/diretoria.service';
import { EconomiaModule } from '../economia/economia.module';
import { EconomiaService } from '../economia/economia.service';
import { FechamentosModule } from '../fechamentos/fechamentos.module';
import { FechamentosService } from '../fechamentos/fechamentos.service';
import { IndicadoresModule } from '../indicadores/indicadores.module';
import { IndicadoresService } from '../indicadores/indicadores.service';
import { MetasModule } from '../metas/metas.module';
import { MetasService } from '../metas/metas.service';
import { NotaFrotaModule } from '../nota-frota/nota-frota.module';
import { NotaFrotaService } from '../nota-frota/nota-frota.service';
import { PostosModule } from '../postos/postos.module';
import { PostosService } from '../postos/postos.service';
import { FichaVeiculoService } from '../veiculos/ficha.service';
import { VeiculosModule } from '../veiculos/veiculos.module';
import { VeiculosService } from '../veiculos/veiculos.service';
import { criarFerramentas, type ServicosFerramentas } from './ferramentas/catalogo';
import { McpController } from './mcp.controller';
import { FERRAMENTAS, McpService } from './mcp.service';

/** Na mesma ordem de `ServicosFerramentas`. */
const SERVICOS = [
  IndicadoresService,
  EconomiaService,
  NotaFrotaService,
  MetasService,
  DiretoriaService,
  ChecklistSemanalService,
  ChamadosService,
  VeiculosService,
  FichaVeiculoService,
  AbastecimentosService,
  PostosService,
  ConciliacaoService,
  FechamentosService,
  ArquivosTemporariosService,
  AuditoriaService,
] as const;

export function montarFerramentas(...s: unknown[]) {
  const [
    indicadores,
    economia,
    notas,
    metas,
    diretoria,
    semanal,
    chamados,
    veiculos,
    ficha,
    abastecimentos,
    postos,
    conciliacao,
    fechamentos,
    arquivos,
    auditoria,
  ] = s;
  return criarFerramentas({
    indicadores,
    economia,
    notas,
    metas,
    diretoria,
    semanal,
    chamados,
    veiculos,
    ficha,
    abastecimentos,
    postos,
    conciliacao,
    fechamentos,
    arquivos,
    auditoria,
  } as ServicosFerramentas);
}

/** POST /mcp (#99): catálogo de ferramentas analíticas só de leitura sobre os services. */
@Module({
  imports: [
    IndicadoresModule,
    EconomiaModule,
    NotaFrotaModule,
    MetasModule,
    DiretoriaModule,
    ChecklistsModule,
    ChamadosModule,
    VeiculosModule,
    AbastecimentosModule,
    PostosModule,
    ConciliacaoModule,
    FechamentosModule,
  ],
  controllers: [McpController],
  providers: [
    { provide: FERRAMENTAS, useFactory: montarFerramentas, inject: [...SERVICOS] },
    McpService,
  ],
  // os dashboards (#107) rodam as mesmas ferramentas com a sessão de quem vê
  exports: [McpService],
})
export class McpModule {}
