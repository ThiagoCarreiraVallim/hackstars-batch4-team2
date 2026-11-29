// Padrão de controller: fino. Valida a borda com ZodPipe, documenta com os mesmos schemas
// e delega ao service. Nada de Drizzle aqui.
import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { escopoDaSessao } from '../auth/escopo';
import { UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe, esquemaOpenApi } from '../comum/zod';
import { VeiculosService, paraUsuario } from './veiculos.service';
import {
  atualizarVeiculoSchema,
  criarVeiculoSchema,
  filtrosVeiculosSchema,
  veiculoRespostaSchema,
  type AtualizarVeiculo,
  type CriarVeiculo,
  type FiltrosVeiculos,
} from './veiculos.schema';

const veiculoDoc = esquemaOpenApi(veiculoRespostaSchema, 'output');
const idPipe = new ZodPipe(z.uuid({ message: 'id deve ser um UUID.' }));

@ApiTags('veiculos')
@ApiBearerAuth()
@Controller('veiculos')
export class VeiculosController {
  constructor(private readonly veiculos: VeiculosService) {}

  @Get()
  @ApiOperation({ summary: 'Lista veículos (filtros por filial, situação, condutor...)' })
  @ApiConsultaZod(filtrosVeiculosSchema)
  @ApiOkResponse({ schema: { type: 'array', items: veiculoDoc } })
  listar(
    @Query(new ZodPipe(filtrosVeiculosSchema)) filtros: FiltrosVeiculos,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.veiculos.listar(filtros, usuario, escopoDaSessao(usuario));
  }

  @Get('placa/:placa')
  @ApiOperation({ summary: 'Veículo pela placa (aceita ABC-1D23 ou abc1d23)' })
  @ApiOkResponse({ schema: veiculoDoc })
  porPlaca(@Param('placa') placa: string, @UsuarioAtual() usuario: Autenticado) {
    return this.veiculos.porPlaca(placa, usuario, escopoDaSessao(usuario));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe do veículo' })
  @ApiOkResponse({ schema: veiculoDoc })
  detalhe(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.veiculos.detalhe(id, usuario, escopoDaSessao(usuario));
  }

  @Post()
  @ApiOperation({ summary: 'Cadastra veículo (cria também o contrato inicial)' })
  @ApiCorpoZod(criarVeiculoSchema)
  @ApiOkResponse({ schema: veiculoDoc })
  async criar(
    @Body(new ZodPipe(criarVeiculoSchema)) dados: CriarVeiculo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return paraUsuario(await this.veiculos.criar(dados, atorId(usuario)), usuario);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza campos do veículo (inclui cartão Prime)' })
  @ApiCorpoZod(atualizarVeiculoSchema)
  @ApiOkResponse({ schema: veiculoDoc })
  async atualizar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarVeiculoSchema)) dados: AtualizarVeiculo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return paraUsuario(await this.veiculos.atualizar(id, dados, atorId(usuario)), usuario);
  }
}
