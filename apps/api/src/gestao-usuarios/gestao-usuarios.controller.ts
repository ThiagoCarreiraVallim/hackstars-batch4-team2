// Gestão de usuários do Logto. Controller fino: valida a borda com ZodPipe e delega ao
// service. Todas as rotas exigem o escopo `usuarios:gerir` (gestor de frota, #127).
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import {
  atualizarUsuarioSchema,
  criarUsuarioSchema,
  filtrosUsuariosSchema,
  idUsuarioSchema,
  listaUsuariosSchema,
  usuarioGeridoSchema,
  type AtualizarUsuario,
  type CriarUsuario,
  type FiltrosUsuarios,
} from './gestao-usuarios.schema';
import { GestaoUsuariosService } from './gestao-usuarios.service';

const usuarioDoc = esquemaOpenApi(usuarioGeridoSchema, 'output');
const idPipe = new ZodPipe(idUsuarioSchema);

@ApiTags('usuarios')
@ApiBearerAuth()
@ExigeEscopo('usuarios:gerir')
@Controller('usuarios')
export class GestaoUsuariosController {
  constructor(private readonly usuarios: GestaoUsuariosService) {}

  @Get()
  @ApiOperation({ summary: 'Lista usuários do Logto com os papéis (busca e paginação)' })
  @ApiConsultaZod(filtrosUsuariosSchema)
  @ApiOkResponse({ schema: esquemaOpenApi(listaUsuariosSchema, 'output') })
  listar(@Query(new ZodPipe(filtrosUsuariosSchema)) filtros: FiltrosUsuarios) {
    return this.usuarios.listar(filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe do usuário (id do Logto)' })
  @ApiOkResponse({ schema: usuarioDoc })
  buscar(@Param('id', idPipe) id: string) {
    return this.usuarios.buscar(id);
  }

  @Post()
  @ApiOperation({ summary: 'Cria usuário no Logto, com senha e papéis' })
  @ApiCorpoZod(criarUsuarioSchema)
  @ApiCreatedResponse({ schema: usuarioDoc })
  criar(
    @Body(new ZodPipe(criarUsuarioSchema)) dados: CriarUsuario,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.usuarios.criar(dados, usuario);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Altera nome, e-mail, senha, suspensão ou papéis' })
  @ApiCorpoZod(atualizarUsuarioSchema)
  @ApiOkResponse({ schema: usuarioDoc })
  atualizar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarUsuarioSchema)) dados: AtualizarUsuario,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.usuarios.atualizar(id, dados, usuario);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Exclui o usuário do Logto' })
  @ApiNoContentResponse()
  excluir(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.usuarios.excluir(id, usuario);
  }
}
