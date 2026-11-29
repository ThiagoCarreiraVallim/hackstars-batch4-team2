import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { respostaUm } from '../comum/respostas';
import { ApiConsultaZod, ZodPipe } from '../comum/zod';
import { EconomiaService } from './economia.service';
import {
  economiaRespostaSchema,
  filtrosEconomiaSchema,
  type FiltrosEconomia,
} from './economia.schema';

@ApiTags('indicadores')
@ApiBearerAuth()
@Controller('indicadores')
export class EconomiaController {
  constructor(private readonly economia: EconomiaService) {}

  @Get('economia')
  @ApiOperation({
    summary:
      'Economia potencial (F11): preço pago × postos da rede na mesma cidade e combustível (p25 e menor preço de hoje). Exige painel:ler ou token de serviço.',
  })
  @ApiConsultaZod(filtrosEconomiaSchema)
  @ApiOkResponse(respostaUm(economiaRespostaSchema))
  obter(
    @Query(new ZodPipe(filtrosEconomiaSchema)) filtros: FiltrosEconomia,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.economia.economia(filtros, usuario);
  }
}
