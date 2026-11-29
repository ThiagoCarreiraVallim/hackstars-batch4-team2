// Login por celular (#56): rotas finas; a regra fica no AcessosService.
import { Body, Controller, Get, Header, HttpCode, Ip, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  ExigeEscopo,
  PermiteSenhaTemporaria,
  Publico,
  UsuarioAtual,
  type Autenticado,
} from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import {
  identificarSchema,
  listarAcessosSchema,
  trocarSenhaSchema,
  type Identificar,
  type ListarAcessos,
  type TrocarSenha,
} from './acessos.schema';
import { AcessosService } from './acessos.service';

const idPipe = new ZodPipe(z.uuid({ message: 'id deve ser um UUID.' }));

@ApiTags('acessos')
@ApiBearerAuth()
@Controller()
export class AcessosController {
  constructor(private readonly acessos: AcessosService) {}

  @Post('auth/identificar')
  @Publico()
  @HttpCode(200)
  @ApiOperation({ summary: 'Resolve o celular para o código de acesso do Logto (login_hint)' })
  @ApiCorpoZod(identificarSchema)
  identificar(@Body(new ZodPipe(identificarSchema)) corpo: Identificar, @Ip() ip: string) {
    return this.acessos.identificar(corpo.celular, ip ?? 'desconhecido');
  }

  @Get('acessos')
  @ExigeEscopo('acessos:resetar')
  @ApiOperation({ summary: 'Pessoas da sua área e a situação do acesso' })
  @ApiConsultaZod(listarAcessosSchema)
  listar(
    @Query(new ZodPipe(listarAcessosSchema)) filtro: ListarAcessos,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.acessos.listar(filtro, usuario);
  }

  @Post('acessos/:pessoaId/reset')
  @ExigeEscopo('acessos:resetar')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Gera uma senha temporária de 6 dígitos (mostrada uma vez)' })
  resetar(@Param('pessoaId', idPipe) pessoaId: string, @UsuarioAtual() usuario: Autenticado) {
    return this.acessos.resetar(pessoaId, usuario);
  }

  @Post('me/senha')
  @PermiteSenhaTemporaria()
  @HttpCode(204)
  @ApiOperation({ summary: 'Troca a senha (obrigatória depois de uma senha temporária)' })
  @ApiCorpoZod(trocarSenhaSchema)
  async trocarSenha(
    @Body(new ZodPipe(trocarSenhaSchema)) corpo: TrocarSenha,
    @UsuarioAtual() usuario: Autenticado,
  ): Promise<void> {
    await this.acessos.trocarSenha(usuario, corpo);
  }
}
