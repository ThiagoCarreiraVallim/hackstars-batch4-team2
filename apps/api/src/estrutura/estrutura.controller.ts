import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { ExigeEscopo, UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista as lista, respostaUm as um } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { filtrosVeiculosSchema, veiculoRespostaSchema } from '../veiculos/veiculos.schema';
import { VeiculosService } from '../veiculos/veiculos.service';
import { EstruturaService } from './estrutura.service';
import {
  atualizarDepartamentoSchema,
  atualizarFilialSchema,
  atualizarSubunidadeSchema,
  criarDepartamentoSchema,
  criarFilialSchema,
  criarSubunidadeSchema,
  departamentoRespostaSchema,
  empresaRespostaSchema,
  filialRespostaSchema,
  filtrosDepartamentosSchema,
  filtrosFiliaisSchema,
  filtrosSubunidadesSchema,
  subunidadeRespostaSchema,
  type AtualizarDepartamento,
  type AtualizarFilial,
  type AtualizarSubunidade,
  type CriarDepartamento,
  type CriarFilial,
  type CriarSubunidade,
  type FiltrosDepartamentos,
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
  @ApiOperation({ summary: 'Filiais (cidades), com contagem de veículos; gestor vê a dele' })
  @ApiConsultaZod(filtrosFiliaisSchema)
  @ApiOkResponse(lista(filialRespostaSchema))
  filiais(
    @Query(new ZodPipe(filtrosFiliaisSchema)) filtros: FiltrosFiliais,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.estrutura.filiais(filtros, escopoDaSessao(usuario));
  }

  @Get('filiais/:id')
  @ApiOperation({ summary: 'Detalhe da filial' })
  @ApiOkResponse(um(filialRespostaSchema))
  filial(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.estrutura.filial(id, escopoDaSessao(usuario));
  }

  @Get('filiais/:id/veiculos')
  @ApiOperation({ summary: 'Veículos da filial (contrato do agente)' })
  @ApiOkResponse(lista(veiculoRespostaSchema))
  async veiculosDaFilial(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    const escopo = escopoDaSessao(usuario);
    await this.estrutura.filial(id, escopo);
    return this.veiculos.listar(
      filtrosVeiculosSchema.parse({ filialId: id, limite: 1000 }),
      usuario,
      escopo,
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
  @ApiOperation({
    summary: 'Departamentos (ativos primeiro), com pessoas e veículos; gestor vê os setores dele',
  })
  @ApiConsultaZod(filtrosDepartamentosSchema)
  @ApiOkResponse(lista(departamentoRespostaSchema))
  departamentos(
    @Query(new ZodPipe(filtrosDepartamentosSchema)) filtros: FiltrosDepartamentos,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.estrutura.departamentos(filtros, usuario, escopoDaSessao(usuario));
  }

  @Post('departamentos')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Cria departamento (código gerado do nome)' })
  @ApiCorpoZod(criarDepartamentoSchema)
  @ApiOkResponse(um(departamentoRespostaSchema))
  criarDepartamento(
    @Body(new ZodPipe(criarDepartamentoSchema)) dados: CriarDepartamento,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.estrutura.criarDepartamento(dados, atorId(usuario));
  }

  @Patch('departamentos/:id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({
    summary: 'Renomeia, descontinua (em uso: confirmar=true) ou reativa departamento',
  })
  @ApiCorpoZod(atualizarDepartamentoSchema)
  @ApiOkResponse(um(departamentoRespostaSchema))
  atualizarDepartamento(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarDepartamentoSchema)) dados: AtualizarDepartamento,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.estrutura.atualizarDepartamento(id, dados, atorId(usuario));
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
  @ExigeEscopo('veiculos:editar')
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
  @ExigeEscopo('veiculos:editar')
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
