import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AgenteChatClient } from './agente-chat.client';
import { AssistenteController } from './assistente.controller';
import { AssistenteConversasRepositorio } from './assistente.repositorio';
import { AssistenteModule } from './assistente.module';
import { AssistenteService } from './assistente.service';

describe('AssistenteModule', () => {
  it('monta controller, service, repositório e o cliente do agente (sem token = desligado)', async () => {
    const m = await compilarModulo(AssistenteModule);
    expect(m.get(AssistenteController)).toBeInstanceOf(AssistenteController);
    expect(m.get(AssistenteService)).toBeInstanceOf(AssistenteService);
    expect(m.get(AssistenteConversasRepositorio)).toBeDefined();
    expect(m.get(AgenteChatClient).configurado).toBe(false);
  });
});
