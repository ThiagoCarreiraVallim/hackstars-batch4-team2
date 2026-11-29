import { Module } from '@nestjs/common';
import { AcessosModule } from '../acessos/acessos.module';
import { EscopoRepositorio, EscopoRepositorioDrizzle } from '../escopo/escopo.repositorio';
import { CadastroController } from './cadastro.controller';
import { CadastroRepositorio, CadastroRepositorioDrizzle } from './cadastro.repositorio';
import { CadastroService } from './cadastro.service';
import { SetoresDoGestor, SetoresDoGestorDrizzle } from './setores.port';

/**
 * /cadastro (#44): Novo cadastro e correção de pessoas e veículos. O download do CRLV é a rota
 * única da ficha (`GET /veiculos/:id/crlv/arquivo`, `CrlvService`).
 */
@Module({
  imports: [AcessosModule],
  controllers: [CadastroController],
  providers: [
    { provide: CadastroRepositorio, useClass: CadastroRepositorioDrizzle },
    { provide: EscopoRepositorio, useClass: EscopoRepositorioDrizzle },
    { provide: SetoresDoGestor, useClass: SetoresDoGestorDrizzle },
    CadastroService,
  ],
})
export class CadastroModule {}
