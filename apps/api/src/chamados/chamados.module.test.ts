import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { configTeste } from '../__fixtures__/config';
import { AgenteClient } from '../lib/agente.client';
import { ChamadosModule, criarAgenteChamados } from './chamados.module';
import { ChamadosRepositorio, ChamadosRepositorioDrizzle } from './chamados.repositorio';
import { AGENTE_CHAMADOS, ChamadosService } from './chamados.service';

describe('ChamadosModule', () => {
  it('liga o service ao repositório Drizzle e ao agente (C1)', async () => {
    const modulo = await compilarModulo(ChamadosModule);
    expect(modulo.get(ChamadosRepositorio)).toBeInstanceOf(ChamadosRepositorioDrizzle);
    expect(modulo.get(ChamadosService)).toBeInstanceOf(ChamadosService);
    expect(modulo.get(AGENTE_CHAMADOS)).toBeInstanceOf(AgenteClient);
    await modulo.close();
  });

  it('sem AGENTE_NOTIFICACAO_TOKEN o aviso fica desligado', () => {
    expect(criarAgenteChamados(configTeste({ NODE_ENV: 'test' })).configurado).toBe(false);
    expect(
      criarAgenteChamados(configTeste({ NODE_ENV: 'test', AGENTE_NOTIFICACAO_TOKEN: 'x' }))
        .configurado,
    ).toBe(true);
  });
});
