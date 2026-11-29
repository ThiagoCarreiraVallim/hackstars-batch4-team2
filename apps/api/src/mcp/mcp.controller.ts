import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { McpService } from './mcp.service';

const SEM_STREAM = {
  jsonrpc: '2.0',
  id: null,
  error: { code: -32000, message: 'Este servidor MCP não abre stream: use POST /mcp.' },
};

/**
 * MCP (Streamable HTTP, sem sessão, resposta JSON). O corpo sai como o protocolo manda, fora do
 * SnakeCaseInterceptor (`@Res()`): `inputSchema`, `structuredContent` etc. ficam em camelCase.
 */
@ApiTags('mcp')
@ApiBearerAuth()
@Controller('mcp')
export class McpController {
  constructor(private readonly mcp: McpService) {}

  @Post()
  @ApiOperation({
    summary:
      'MCP só de leitura (JSON-RPC: initialize, tools/list, tools/call) com o token delegado ou o da pessoa; o token de serviço sozinho não entra',
  })
  async post(
    @Body() corpo: unknown,
    @UsuarioAtual() usuario: Autenticado,
    @Res() res: Response,
  ): Promise<void> {
    if (usuario.tipo === 'servico') {
      throw new ForbiddenException(
        'O /mcp roda com a identidade de quem pergunta: use o token de POST /auth/token-delegado.',
      );
    }
    const resposta = await this.mcp.responder(corpo, usuario);
    if (!resposta) {
      res.status(202).end();
      return;
    }
    res.status(200).json(resposta);
  }

  @Get()
  @HttpCode(405)
  @ApiOperation({ summary: 'Sem stream SSE neste servidor (405)' })
  semStream(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Allow', 'POST');
    return SEM_STREAM;
  }

  @Delete()
  @HttpCode(405)
  @ApiOperation({ summary: 'Sem sessão para encerrar (405)' })
  semSessao(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Allow', 'POST');
    return SEM_STREAM;
  }
}
