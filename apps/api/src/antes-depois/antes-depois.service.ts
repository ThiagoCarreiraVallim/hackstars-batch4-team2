import type { Restricao } from '@frota/auth';
import { Inject, Injectable } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { AntesDepoisRepositorio } from './antes-depois.repositorio';
import type { IndicadoresAntesDepois } from './antes-depois.schema';
import { JANELA_ENTREGAS_MS, calcularIndicadores, inicioPeriodoChamados } from './indicadores';

@Injectable()
export class AntesDepoisService {
  constructor(
    private readonly repo: AntesDepoisRepositorio,
    @Inject(CONFIG) private readonly config: Pick<Config, 'CHECKLIST_POLITICA_INICIO'>,
  ) {}

  /** Indicadores medidos na área (filtro pedido ∩ escopo da sessão, C4). */
  async indicadores(area: Restricao, agora = new Date()): Promise<IndicadoresAntesDepois> {
    const veiculos = await this.repo.veiculos(area);
    const [checklists, chamados] = await Promise.all([
      this.repo.checklists(
        veiculos.map((v) => v.id),
        new Date(agora.getTime() - JANELA_ENTREGAS_MS),
      ),
      this.repo.chamados(area, inicioPeriodoChamados(agora), agora),
    ]);
    return calcularIndicadores({
      veiculos,
      checklists,
      chamados,
      agora,
      politicaInicio: this.config.CHECKLIST_POLITICA_INICIO,
    });
  }
}
