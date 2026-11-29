import { Module } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { AgenteChatClient } from './agente-chat.client';
import { AssistenteController } from './assistente.controller';
import {
  AssistenteConversasRepositorio,
  AssistenteConversasRepositorioDrizzle,
} from './assistente.repositorio';
import { AssistenteService } from './assistente.service';

/** Chat web do assistente (#105): proxy do SSE do agente e lista de conversas. */
@Module({
  controllers: [AssistenteController],
  providers: [
    { provide: AssistenteConversasRepositorio, useClass: AssistenteConversasRepositorioDrizzle },
    {
      provide: AgenteChatClient,
      useFactory: (c: Config) =>
        new AgenteChatClient({ url: c.AGENTE_URL, chatToken: c.AGENTE_CHAT_TOKEN }),
      inject: [CONFIG],
    },
    AssistenteService,
  ],
})
export class AssistenteModule {}
