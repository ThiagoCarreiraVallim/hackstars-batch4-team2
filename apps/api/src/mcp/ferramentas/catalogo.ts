// Catálogo do /mcp, na ordem em que o tools/list anuncia: as leituras da primeira leva (#99)
// e, por último, os arquivos (relatório e gráfico, #102), que rodam sobre as leituras.
import type { AbastecimentosService } from '../../abastecimentos/abastecimentos.service';
import type { ArquivosTemporariosService } from '../../armazenamento/arquivos-temporarios';
import type { ChamadosService } from '../../chamados/chamados.service';
import type { ChecklistSemanalService } from '../../checklists/semanal/checklist-semanal.service';
import type { ConciliacaoService } from '../../conciliacao/conciliacao.service';
import type { AuditoriaService } from '../../core/auditoria.service';
import type { DiretoriaService } from '../../diretoria/diretoria.service';
import type { EconomiaService } from '../../economia/economia.service';
import type { FechamentosService } from '../../fechamentos/fechamentos.service';
import type { IndicadoresService } from '../../indicadores/indicadores.service';
import type { MetasService } from '../../metas/metas.service';
import type { NotaFrotaService } from '../../nota-frota/nota-frota.service';
import type { PostosService } from '../../postos/postos.service';
import type { FichaVeiculoService } from '../../veiculos/ficha.service';
import type { VeiculosService } from '../../veiculos/veiculos.service';
import type { Ferramenta } from '../ferramenta';
import { ferramentasArquivos } from './arquivos';
import { ferramentasDesempenho } from './desempenho';
import { ferramentasFinanceiro } from './financeiro';
import { ferramentasIndicadores } from './indicadores';
import { ferramentasOperacao } from './operacao';
import { ferramentasVeiculos } from './veiculos';

export interface ServicosFerramentas {
  indicadores: IndicadoresService;
  economia: EconomiaService;
  notas: NotaFrotaService;
  metas: MetasService;
  diretoria: DiretoriaService;
  semanal: ChecklistSemanalService;
  chamados: ChamadosService;
  veiculos: VeiculosService;
  ficha: FichaVeiculoService;
  abastecimentos: AbastecimentosService;
  postos: PostosService;
  conciliacao: ConciliacaoService;
  fechamentos: FechamentosService;
  /** Relatórios e gráficos (#102): storage com link temporário e auditoria. */
  arquivos: ArquivosTemporariosService;
  auditoria: AuditoriaService;
}

export function criarFerramentas(s: ServicosFerramentas): Ferramenta[] {
  const leitura = [
    ...ferramentasIndicadores(s),
    ...ferramentasDesempenho(s),
    ...ferramentasOperacao(s),
    ...ferramentasVeiculos(s),
    ...ferramentasFinanceiro(s),
  ];
  return [
    ...leitura,
    ...ferramentasArquivos({
      leitura,
      servicos: s,
      arquivos: s.arquivos,
      auditoria: s.auditoria,
    }),
  ];
}
