import { restringir } from '@frota/auth';
import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { ExigeEscopo, UsuarioAtual, atorId, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaLista, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { RegrasAbastecimentoService } from './regras-abastecimento.service';
import {
  atualizarRegraSchema,
  capacidadeVeiculoSchema,
  atualizarTanqueSchema,
  criarRegraSchema,
  criarTanqueSchema,
  filtrosRegrasSchema,
  filtrosTanquesSchema,
  filtrosTanquesVeiculosSchema,
  listaTanquesVeiculosSchema,
  regraRespostaSchema,
  tanqueRespostaSchema,
  tanqueVeiculoSchema,
  vigenteSchema,
  type AtualizarRegra,
  type AtualizarTanque,
  type CapacidadeVeiculo,
  type CriarRegra,
  type CriarTanque,
  type FiltrosRegras,
  type FiltrosTanques,
  type FiltrosTanquesVeiculos,
} from './regras-abastecimento.schema';

@ApiTags('regras-abastecimento')
@ApiBearerAuth()
@Controller()
export class RegrasAbastecimentoController {
  constructor(private readonly regras: RegrasAbastecimentoService) {}

  @Get('regras-abastecimento')
  @ApiOperation({ summary: 'Regras de abastecimento (F14)' })
  @ApiConsultaZod(filtrosRegrasSchema)
  @ApiOkResponse(respostaLista(regraRespostaSchema))
  listar(@Query(new ZodPipe(filtrosRegrasSchema)) filtros: FiltrosRegras) {
    return this.regras.listar(filtros);
  }

  @Get('regras-abastecimento/vigente')
  @ApiOperation({ summary: 'Regra que vale para o veículo (veículo > filial > geral)' })
  @ApiConsultaZod(vigenteSchema)
  @ApiOkResponse(respostaUm(regraRespostaSchema))
  vigente(@Query(new ZodPipe(vigenteSchema)) { veiculoId }: { veiculoId: string }) {
    return this.regras.vigente(veiculoId);
  }

  // antes de ':id': senão o idPipe recusa "tanques-veiculos"
  @Get('regras-abastecimento/tanques-veiculos')
  @ApiOperation({
    summary: 'Capacidade do tanque por veículo (a do veículo sobrepõe a do modelo)',
    description: 'Paginado; busca por placa, marca ou modelo. Respeita a área da sessão (C4).',
  })
  @ApiConsultaZod(filtrosTanquesVeiculosSchema)
  @ApiOkResponse(respostaUm(listaTanquesVeiculosSchema))
  tanquesVeiculos(
    @Query(new ZodPipe(filtrosTanquesVeiculosSchema)) filtros: FiltrosTanquesVeiculos,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.regras.tanquesVeiculos(
      filtros,
      restringir({ filialId: filtros.filialId }, escopoDaSessao(usuario)),
    );
  }

  @Put('regras-abastecimento/tanques-veiculos/:veiculoId')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Define a capacidade do tanque do veículo (null = usa a do modelo)' })
  @ApiCorpoZod(capacidadeVeiculoSchema)
  @ApiOkResponse(respostaUm(tanqueVeiculoSchema))
  definirTanqueVeiculo(
    @Param('veiculoId', idPipe) veiculoId: string,
    @Body(new ZodPipe(capacidadeVeiculoSchema)) dados: CapacidadeVeiculo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.regras.definirTanqueVeiculo(veiculoId, dados, atorId(usuario));
  }

  @Get('regras-abastecimento/:id')
  @ApiOperation({ summary: 'Detalhe da regra' })
  @ApiOkResponse(respostaUm(regraRespostaSchema))
  detalhe(@Param('id', idPipe) id: string) {
    return this.regras.detalhe(id);
  }

  @Post('regras-abastecimento')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Cria regra (geral, por filial ou por veículo)' })
  @ApiCorpoZod(criarRegraSchema)
  @ApiOkResponse(respostaUm(regraRespostaSchema))
  criar(
    @Body(new ZodPipe(criarRegraSchema)) dados: CriarRegra,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.regras.criar(dados, atorId(usuario));
  }

  @Patch('regras-abastecimento/:id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Edita a regra (sobe a versão)' })
  @ApiCorpoZod(atualizarRegraSchema)
  @ApiOkResponse(respostaUm(regraRespostaSchema))
  atualizar(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarRegraSchema)) dados: AtualizarRegra,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.regras.atualizar(id, dados, atorId(usuario));
  }

  @Delete('regras-abastecimento/:id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Desativa a regra (não apaga)' })
  @ApiOkResponse(respostaUm(regraRespostaSchema))
  desativar(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.regras.desativar(id, atorId(usuario));
  }

  @Get('tanques-modelo')
  @ApiOperation({ summary: 'Capacidade do tanque por marca e modelo (regra 2)' })
  @ApiConsultaZod(filtrosTanquesSchema)
  @ApiOkResponse(respostaLista(tanqueRespostaSchema))
  tanques(@Query(new ZodPipe(filtrosTanquesSchema)) filtros: FiltrosTanques) {
    return this.regras.tanques(filtros);
  }

  @Get('tanques-modelo/:id')
  @ApiOperation({ summary: 'Detalhe do tanque do modelo' })
  @ApiOkResponse(respostaUm(tanqueRespostaSchema))
  tanque(@Param('id', idPipe) id: string) {
    return this.regras.tanque(id);
  }

  @Post('tanques-modelo')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Cadastra capacidade do tanque de um modelo' })
  @ApiCorpoZod(criarTanqueSchema)
  @ApiOkResponse(respostaUm(tanqueRespostaSchema))
  criarTanque(
    @Body(new ZodPipe(criarTanqueSchema)) dados: CriarTanque,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.regras.criarTanque(dados, atorId(usuario));
  }

  @Patch('tanques-modelo/:id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Edita capacidade do tanque' })
  @ApiCorpoZod(atualizarTanqueSchema)
  @ApiOkResponse(respostaUm(tanqueRespostaSchema))
  atualizarTanque(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(atualizarTanqueSchema)) dados: AtualizarTanque,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.regras.atualizarTanque(id, dados, atorId(usuario));
  }

  @Delete('tanques-modelo/:id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Remove o tanque do modelo' })
  @ApiOkResponse(respostaUm(tanqueRespostaSchema))
  removerTanque(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    return this.regras.removerTanque(id, atorId(usuario));
  }
}
