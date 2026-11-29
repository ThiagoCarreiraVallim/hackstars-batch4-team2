import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { idPipe, respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import { CotasService } from './cotas.service';
import {
  atualizarCotaSchema,
  consultaCotaSchema,
  cotaRespostaSchema,
  type AtualizarCota,
  type ConsultaCota,
} from './cotas.schema';

@ApiTags('cotas')
@ApiBearerAuth()
@Controller('pessoas/:pessoaId/cota-combustivel')
export class CotasController {
  constructor(private readonly cotas: CotasService) {}

  @Get()
  @ApiOperation({
    summary: 'Cota pessoal de combustível no mês (Cuiabá): cota, consumido e restante em litros',
  })
  @ApiConsultaZod(consultaCotaSchema)
  @ApiOkResponse(respostaUm(cotaRespostaSchema))
  consultar(
    @Param('pessoaId', idPipe) pessoaId: string,
    @Query(new ZodPipe(consultaCotaSchema)) consulta: ConsultaCota,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.cotas.consultar(pessoaId, consulta.mes, usuario);
  }

  @Patch()
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Define a cota pessoal (litros/mês); null tira a cota' })
  @ApiCorpoZod(atualizarCotaSchema)
  @ApiOkResponse(respostaUm(cotaRespostaSchema))
  definir(
    @Param('pessoaId', idPipe) pessoaId: string,
    @Body(new ZodPipe(atualizarCotaSchema)) corpo: AtualizarCota,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.cotas.definir(pessoaId, corpo.cotaLitrosMes, usuario);
  }
}
