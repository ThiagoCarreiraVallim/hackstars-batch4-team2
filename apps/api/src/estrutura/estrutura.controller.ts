import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista as lista, respostaUm as um } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { filtrosVeiculosSchema, veiculoRespostaSchema } from '../veiculos/veiculos.schema';
import { VeiculosService } from '../veiculos/veiculos.service';
import { EstruturaService } from './estrutura.service';
import {
  atualizarFilialSchema,
  atualizarSubunidadeSchema,
  criarFilialSchema,
  criarSubunidadeSchema,
  departamentoRespostaSchema,
  empresaRespostaSchema,
  filialRespostaSchema,
  filtrosFiliaisSchema,
  filtrosSubunidadesSchema,
  subunidadeRespostaSchema,
  type AtualizarFilial,
  type AtualizarSubunidade,
  type CriarFilial,
  type CriarSubunidade,
  type FiltrosFiliais,
  type FiltrosSubunidades,
} from './estrutura.schema';

@ApiTags('estrutura')
@ApiBearerAuth()
@Controller()
export class EstruturaController {
  constructor(
    private readonly estrutura: EstruturaService,
    private readonly veiculos: VeiculosService,
  ) {}

  @Get('empresas')
  @ApiOperation({ summary: 'Empresas do grupo, com contagem de filiais e veículos' })
  @ApiOkResponse(lista(empresaRespostaSchema))
  empresas() {
    return this.estrutura.empresas();
  }

  @Get('empresas/:id')
  @ApiOperation({ summary: 'Detalhe da empresa' })
  @ApiOkResponse(um(empresaRespostaSchema))
  empresa(@Param('id', idPipe) id: string) {
    return this.estrutura.empresa(id);
  }

  @Get('filiais')
  @ApiOperation({ summary: 'Filiais (cidades), com contagem de veículos' })
  @ApiConsultaZod(filtrosFiliaisSchema)
  @ApiOkResponse(lista(filialRespostaSchema))
  filiais(@Query(new ZodPipe(filtrosFiliaisSchema)) filtros: FiltrosFiliais) {
    return this.estrutura.filiais(filtros);
  }

  @Get('filiais/:id')
  @ApiOperation({ summary: 'Detalhe da filial' })
  @ApiOkResponse(um(filialRespostaSchema))
  filial(@Param('id', idPipe) id: string) {
    return this.estrutura.filial(id);
  }

  @Get('filiais/:id/veiculos')
  @ApiOperation({ summary: 'Veículos da filial (contrato do agente)' })
  @ApiOkResponse(lista(veiculoRespostaSchema))
  async veiculosDaFilial(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    await this.estrutura.filial(id);
    return this.veiculos.listar(
      filtrosVeiculosSchema.parse({ filialId: id, limite: 1000 }),
      usuario,
    );
  }

  @Post('filiais')
  @ApiOperation({ summary: 'Cadastra filial' })
  @ApiCorpoZod(criarFilialSchema)
  @ApiOkResponse(um(filialRespostaSchema))
  criarFilial(
    @Body(new ZodPipe(criarFilialSchema)) dados: CriarFilial,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.estrutura.criarFilial(dados, atorId(usuario));
  }

  @Patch('filiais/:id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Corrige filial (Cadastro › Filiais; só gestão de frota)' })
  @ApiCorpoZod(atualizarFilialSchema)
  @ApiOkResponse(um(filialRespostaSchema))
  atualizarFilial(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarFilialSchema)) dados: AtualizarFilial,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.estrutura.atualizarFilial(id, dados, usuario);
  }

  @Get('departamentos')
  @ApiOperation({ summary: 'Departamentos, com contagem de veículos' })
  @ApiOkResponse(lista(departamentoRespostaSchema))
  departamentos() {
    return this.estrutura.departamentos();
  }

  @Get('subunidades')
  @ApiOperation({ summary: 'Subunidades: regional, departamento, centro de custo (área)...' })
  @ApiConsultaZod(filtrosSubunidadesSchema)
  @ApiOkResponse(lista(subunidadeRespostaSchema))
  subunidades(@Query(new ZodPipe(filtrosSubunidadesSchema)) filtros: FiltrosSubunidades) {
    return this.estrutura.subunidades(filtros);
  }

  @Get('subunidades/:id')
  @ApiOperation({ summary: 'Detalhe da subunidade' })
  @ApiOkResponse(um(subunidadeRespostaSchema))
  subunidade(@Param('id', idPipe) id: string) {
    return this.estrutura.subunidade(id);
  }

  @Post('subunidades')
  @ApiOperation({ summary: 'Cadastra subunidade' })
  @ApiCorpoZod(criarSubunidadeSchema)
  @ApiOkResponse(um(subunidadeRespostaSchema))
  criarSubunidade(
    @Body(new ZodPipe(criarSubunidadeSchema)) dados: CriarSubunidade,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.estrutura.criarSubunidade(dados, atorId(usuario));
  }

  @Patch('subunidades/:id')
  @ApiOperation({ summary: 'Atualiza subunidade (ativo = false desativa)' })
  @ApiCorpoZod(atualizarSubunidadeSchema)
  @ApiOkResponse(um(subunidadeRespostaSchema))
  atualizarSubunidade(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarSubunidadeSchema)) dados: AtualizarSubunidade,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.estrutura.atualizarSubunidade(id, dados, atorId(usuario));
  }
}
