import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { escopoDaSessao } from '../auth/escopo';
import { ExigeEscopoDaPessoa, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { respostaLista } from '../comum/respostas';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { AbastecimentosService } from './abastecimentos.service';
import {
  abastecimentoRespostaSchema,
  consumoRespostaSchema,
  filtrosAbastecimentosSchema,
  filtrosConsumoSchema,
  type FiltrosAbastecimentos,
  type FiltrosConsumo,
} from './abastecimentos.schema';

@ApiTags('abastecimentos')
@ApiBearerAuth()
@Controller('abastecimentos')
export class AbastecimentosController {
  constructor(private readonly abastecimentos: AbastecimentosService) {}

  @Get()
  // #127: extrato de abastecimento (a diretoria vê só o resumo: painel e consumo)
  @ExigeEscopoDaPessoa('abastecimentos:ler')
  @ApiOperation({
    summary: 'Transações do Prime (filtros por veículo, condutor, período, status, bloqueio)',
  })
  @ApiConsultaZod(filtrosAbastecimentosSchema)
  @ApiOkResponse(respostaLista(abastecimentoRespostaSchema))
  listar(
    @Query(new ZodPipe(filtrosAbastecimentosSchema)) filtros: FiltrosAbastecimentos,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.abastecimentos.listar(filtros, escopoDaSessao(usuario));
  }

  @Get('consumo')
  @ApiOperation({ summary: 'Consumo km/l e custo por km por veículo no período (F06/F14)' })
  @ApiConsultaZod(filtrosConsumoSchema)
  @ApiOkResponse(respostaLista(consumoRespostaSchema))
  consumo(
    @Query(new ZodPipe(filtrosConsumoSchema)) filtros: FiltrosConsumo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.abastecimentos.consumo(filtros, escopoDaSessao(usuario));
  }
}
