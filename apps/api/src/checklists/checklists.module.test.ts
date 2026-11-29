import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AgenteClient } from '../lib/agente.client';
import { ChecklistsModule } from './checklists.module';
import { ChecklistsRepositorio, ChecklistsRepositorioDrizzle } from './checklists.repositorio';
import { ChecklistsService } from './checklists.service';
import { PreValidacaoService } from './ia/pre-validacao.service';
import { PRIME } from './prime';
import {
  ChecklistSemanalRepositorio,
  ChecklistSemanalRepositorioDrizzle,
} from './semanal/checklist-semanal.repositorio';
import {
  AGENTE,
  ChecklistSemanalService,
  OPCOES_SEMANAL,
} from './semanal/checklist-semanal.service';
import { escopoDaSessao } from '../auth/escopo';
import { ESCOPO, type PortaEscopo } from './semanal/escopo';

describe('ChecklistsModule', () => {
  it('liga os services aos repositórios Drizzle; sem PRIME_API_URL o Prime fica null', async () => {
    const modulo = await compilarModulo(ChecklistsModule);
    expect(modulo.get(ChecklistsRepositorio)).toBeInstanceOf(ChecklistsRepositorioDrizzle);
    expect(modulo.get(ChecklistSemanalRepositorio)).toBeInstanceOf(
      ChecklistSemanalRepositorioDrizzle,
    );
    expect(modulo.get(ChecklistsService)).toBeInstanceOf(ChecklistsService);
    // #86: o envio final usa o token da pré-validação
    expect(modulo.get(PreValidacaoService)).toBeInstanceOf(PreValidacaoService);
    expect(modulo.get(ChecklistSemanalService)).toBeInstanceOf(ChecklistSemanalService);
    expect(modulo.get(PRIME)).toBeNull();
    expect(modulo.get(AGENTE)).toBeInstanceOf(AgenteClient);
    expect(modulo.get(OPCOES_SEMANAL)).toEqual({ politicaInicio: undefined, tickIntervaloS: 0 });
    expect(modulo.get<PortaEscopo>(ESCOPO).escopoDaSessao).toBe(escopoDaSessao);
    await modulo.close();
  });
});
