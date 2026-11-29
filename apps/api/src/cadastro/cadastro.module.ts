import { Module } from '@nestjs/common';
import { AcessosModule } from '../acessos/acessos.module';
import { CadastroController } from './cadastro.controller';
import { CadastroRepositorio, CadastroRepositorioDrizzle } from './cadastro.repositorio';
import { CadastroService } from './cadastro.service';
import { SetoresDoGestor, SetoresDoGestorAuditoria } from './setores.port';

/** /cadastro (#44): Novo cadastro, correção de pessoas e veículos e download do CRLV. */
@Module({
  imports: [AcessosModule],
  controllers: [CadastroController],
  providers: [
    { provide: CadastroRepositorio, useClass: CadastroRepositorioDrizzle },
    { provide: SetoresDoGestor, useClass: SetoresDoGestorAuditoria },
    CadastroService,
  ],
})
export class CadastroModule {}
