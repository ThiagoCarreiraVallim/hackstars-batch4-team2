import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiCorpoZod, ZodPipe } from '../comum/zod';
import { pedidoChatSchema, type PedidoChat } from './assistente.schema';
import { AssistenteService } from './assistente.service';
import { repassarSse } from './repasse';

/** Teto de um turno (o token delegado vale 15 min). */
export const TETO_TURNO_MS = 5 * 60 * 1000;

const CABECALHOS_SSE = {
  'content-type': 'text/event-stream; charset=utf-8',
  // sem isto, um proxy que bufferiza entrega a resposta inteira de uma vez
  'cache-control': 'no-cache, no-transform',
  'x-accel-buffering': 'no',
  connection: 'keep-alive',
};

/** Papel conferido no service (gestão, diretoria, financeiro e TI; cada pessoa só as suas). */
@ApiTags('assistente')
@ApiBearerAuth()
@Controller('assistente')
export class AssistenteController {
  constructor(private readonly assistente: AssistenteService) {}

  @Get('conversas')
  @ApiOperation({ summary: 'Conversas do assistente de quem chamou (mais recente primeiro)' })
  listar(@UsuarioAtual() usuario: Autenticado) {
    return this.assistente.listar(usuario);
  }

  /**
   * Fora do SnakeCaseInterceptor (`@Res()`): os artefatos vão como no evento `artifact` do
   * stream (`toolCallId`, colunas do relatório), e a tela usa o mesmo desenho nos dois.
   */
  @Get('conversas/:id')
  @ApiOperation({
    summary:
      'Uma conversa própria com as falas, os artefatos de cada resposta e a confirmação pendente',
  })
  async conversa(
    @Param('id', new ZodPipe(z.uuid())) id: string,
    @UsuarioAtual() usuario: Autenticado,
    @Res() res: Response,
  ): Promise<void> {
    const c = await this.assistente.conversa(id, usuario);
    res.status(200).json({
      id: c.id,
      titulo: c.titulo,
      criado_em: c.criadoEm,
      atualizado_em: c.atualizadoEm,
      mensagens: c.mensagens,
      pendente: c.pendente,
    });
  }

  @Post('chat')
  @ApiOperation({
    summary:
      'Um turno do assistente em SSE (start, messages, updates, plan, artifact, validation, error, done; contrato em @frota/domain › assistente.ts). Sem conversa_id, cria a conversa. 20 perguntas por 10 min (429). Fechar o stream para o turno.',
  })
  @ApiProduces('text/event-stream')
  @ApiCorpoZod(pedidoChatSchema)
  async chat(
    @Body(new ZodPipe(pedidoChatSchema)) pedido: PedidoChat,
    @UsuarioAtual() usuario: Autenticado,
    @Res() res: Response,
  ): Promise<void> {
    // tudo que pode falhar com status (403, 404, 429, 503, 409, 502) vem antes do primeiro byte
    const turno = await this.assistente.iniciarTurno(pedido, usuario);
    const cliente = new AbortController();
    const aoFechar = () => {
      if (!res.writableFinished) cliente.abort();
    };
    res.on('close', aoFechar);
    const sinal = AbortSignal.any([cliente.signal, AbortSignal.timeout(TETO_TURNO_MS)]);
    let corpo: ReadableStream<Uint8Array>;
    try {
      corpo = await this.assistente.abrir(turno, sinal);
    } catch (erro) {
      res.off('close', aoFechar);
      if (cliente.signal.aborted) {
        await this.assistente.concluir(turno, { status: 'cancelado', ferramentas: [] });
        return;
      }
      throw erro;
    }
    res.status(200).set(CABECALHOS_SSE);
    res.flushHeaders();
    const resumo = await repassarSse(
      corpo,
      (pedaco) => {
        if (!res.destroyed && !res.writableEnded) res.write(pedaco);
      },
      cliente.signal,
      turno.inicio,
    );
    res.off('close', aoFechar);
    if (!res.writableEnded) res.end();
    await this.assistente.concluir(turno, resumo);
  }
}
