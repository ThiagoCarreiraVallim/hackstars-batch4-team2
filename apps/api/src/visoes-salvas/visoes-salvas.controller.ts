import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiCorpoZod, ZodPipe } from '../comum/zod';
import {
  atualizarVisaoSchema,
  criarVisaoSchema,
  type AtualizarVisao,
  type CriarVisao,
} from './visoes-salvas.schema';
import { VisoesSalvasService } from './visoes-salvas.service';

/** Papel conferido no service (gestão de frota e diretoria; cada pessoa só as próprias). */
@ApiTags('visoes-salvas')
@ApiBearerAuth()
@Controller('visoes-salvas')
export class VisoesSalvasController {
  constructor(private readonly visoes: VisoesSalvasService) {}

  @Get()
  @ApiOperation({ summary: 'Visões personalizadas salvas por quem chamou (mais recente primeiro)' })
  listar(@UsuarioAtual() usuario: Autenticado) {
    return this.visoes.listar(usuario);
  }

  @Post()
  @ApiOperation({ summary: 'Salva uma visão (nome único por pessoa, até 50 visões)' })
  @ApiCorpoZod(criarVisaoSchema)
  criar(
    @Body(new ZodPipe(criarVisaoSchema)) dados: CriarVisao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.visoes.criar(dados, usuario);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Atualiza o nome e/ou a configuração de uma visão própria' })
  @ApiCorpoZod(atualizarVisaoSchema)
  atualizar(
    @Param('id', new ZodPipe(z.uuid())) id: string,
    @Body(new ZodPipe(atualizarVisaoSchema)) dados: AtualizarVisao,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.visoes.atualizar(id, dados, usuario);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Apaga uma visão própria' })
  async apagar(
    @Param('id', new ZodPipe(z.uuid())) id: string,
    @UsuarioAtual() usuario: Autenticado,
  ): Promise<void> {
    await this.visoes.apagar(id, usuario);
  }
}
