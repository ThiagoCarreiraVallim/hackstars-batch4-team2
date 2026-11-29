// Rotas do /cadastro (#44). Finas: validação com ZodPipe e regra no CadastroService.
// Correção (abas Pessoas e Veículos) exige `veiculos:editar`; o Novo cadastro também aceita o
// gestor de filial na própria filial (checado no service).
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ExigeEscopo, UsuarioAtual, type Autenticado } from '../auth/usuario-atual';
import { ApiConsultaZod, ApiCorpoZod, ZodPipe } from '../comum/zod';
import {
  corrigirPessoaSchema,
  corrigirVeiculoSchema,
  criarPessoaSchema,
  criarVeiculoCadastroSchema,
  filtrosPessoasSchema,
  filtrosVeiculosCadastroSchema,
  registroSchema,
  type CorrigirPessoa,
  type CorrigirVeiculo,
  type CriarPessoa,
  type CriarVeiculoCadastro,
  type FiltrosPessoas,
  type FiltrosVeiculosCadastro,
} from './cadastro.schema';
import { CadastroService } from './cadastro.service';

const idPipe = new ZodPipe(z.uuid({ message: 'id deve ser um UUID.' }));

@ApiTags('cadastro')
@ApiBearerAuth()
@Controller()
export class CadastroController {
  constructor(private readonly cadastro: CadastroService) {}

  @Get('cadastro/resumo')
  @ApiOperation({ summary: 'Base de condutores importada do Prime (KPIs do Novo cadastro)' })
  resumo(@UsuarioAtual() usuario: Autenticado) {
    return this.cadastro.resumo(usuario);
  }

  @Get('cadastro/pessoas')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Pessoas para correção (celular mascarado, 25 por página)' })
  @ApiConsultaZod(filtrosPessoasSchema)
  pessoas(
    @Query(new ZodPipe(filtrosPessoasSchema)) filtros: FiltrosPessoas,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.cadastro.listarPessoas(filtros, usuario);
  }

  @Post('cadastro/pessoas')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Cadastra a pessoa e gera a senha temporária (mostrada uma vez)' })
  @ApiCorpoZod(criarPessoaSchema)
  criarPessoa(
    @Body(new ZodPipe(criarPessoaSchema)) corpo: CriarPessoa,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.cadastro.criarPessoa(corpo, usuario);
  }

  @Patch('cadastro/pessoas/:id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Corrige o cadastro da pessoa (auditado: cadastro.corrigido)' })
  @ApiCorpoZod(corrigirPessoaSchema)
  corrigirPessoa(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(corrigirPessoaSchema)) corpo: CorrigirPessoa,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.cadastro.corrigirPessoa(id, corpo, usuario);
  }

  @Get('cadastro/veiculos')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Veículos para correção (25 por página)' })
  @ApiConsultaZod(filtrosVeiculosCadastroSchema)
  veiculos(
    @Query(new ZodPipe(filtrosVeiculosCadastroSchema)) filtros: FiltrosVeiculosCadastro,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.cadastro.listarVeiculos(filtros, usuario);
  }

  @Post('cadastro/veiculos')
  @ApiOperation({ summary: 'Cadastra o veículo com cota e CRLV' })
  @ApiCorpoZod(criarVeiculoCadastroSchema)
  criarVeiculo(
    @Body(new ZodPipe(criarVeiculoCadastroSchema)) corpo: CriarVeiculoCadastro,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.cadastro.criarVeiculo(corpo, usuario);
  }

  @Patch('cadastro/veiculos/:id')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Corrige o cadastro do veículo (auditado: cadastro.corrigido)' })
  @ApiCorpoZod(corrigirVeiculoSchema)
  corrigirVeiculo(
    @Param('id', idPipe) id: string,
    @Body(new ZodPipe(corrigirVeiculoSchema)) corpo: CorrigirVeiculo,
    @UsuarioAtual() usuario: Autenticado,
  ) {
    return this.cadastro.corrigirVeiculo(id, corpo, usuario);
  }

  @Get('cadastro/registro')
  @ExigeEscopo('veiculos:editar')
  @ApiOperation({ summary: 'Últimos acessos e mudanças de cadastro (sem dado pessoal)' })
  @ApiConsultaZod(registroSchema)
  registro(@Query(new ZodPipe(registroSchema)) q: z.output<typeof registroSchema>) {
    return this.cadastro.registro(q.limite);
  }

  @Get('veiculos/:id/crlv/arquivo')
  @ApiOperation({ summary: 'Baixa o CRLV do veículo (auditado: veiculo.crlv_baixado)' })
  async crlv(@Param('id', idPipe) id: string, @UsuarioAtual() usuario: Autenticado) {
    const { conteudo, mimetype, nome } = await this.cadastro.arquivoCrlv(id, usuario);
    return new StreamableFile(conteudo, {
      type: mimetype,
      disposition: `attachment; filename="${nome}"`,
    });
  }
}
