import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiCorpoZod, ZodPipe } from '../comum/zod';
import { TokenDelegadoService } from './token-delegado.service';
import { emitirTokenDelegadoSchema, type EmitirTokenDelegado } from './token-delegado.schema';
import { PermiteSenhaTemporaria, UsuarioAtual, atorId, type Autenticado } from './usuario-atual';
import { UsuariosService } from './usuarios.service';

@ApiTags('auth')
@Controller()
export class AuthController {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly delegado: TokenDelegadoService,
  ) {}

  @Get('me')
  @PermiteSenhaTemporaria()
  @ApiOperation({ summary: 'Quem está autenticado (pessoa do Logto ou token de serviço)' })
  me(@UsuarioAtual() usuario: Autenticado): Autenticado {
    return usuario;
  }

  @Post('auth/sincronizar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Importa os usuários do Logto pela Management API (M2M)' })
  sincronizar(@UsuarioAtual() usuario: Autenticado) {
    return this.usuarios.sincronizarDoLogto(atorId(usuario));
  }

  @Post('auth/token-delegado')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Token curto (15 min) com a identidade de um usuário, para o agente de IA consultar o /mcp e as rotas por ele. Só o token de serviço.',
  })
  @ApiCorpoZod(emitirTokenDelegadoSchema)
  tokenDelegado(
    @Body(new ZodPipe(emitirTokenDelegadoSchema)) corpo: EmitirTokenDelegado,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.delegado.emitir(corpo.usuarioId, usuario);
  }
}
