import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermiteSenhaTemporaria, UsuarioAtual, atorId, type Autenticado } from './usuario-atual';
import { UsuariosService } from './usuarios.service';

@ApiTags('auth')
@Controller()
export class AuthController {
  constructor(private readonly usuarios: UsuariosService) {}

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
}
