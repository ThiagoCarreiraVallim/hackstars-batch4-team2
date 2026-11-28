import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GestaoUsuariosController } from './gestao-usuarios.controller';
import {
  GestaoUsuariosRepositorio,
  GestaoUsuariosRepositorioLogto,
} from './gestao-usuarios.repositorio';
import { GestaoUsuariosService } from './gestao-usuarios.service';

/** /usuarios: gestão dos usuários do Logto (reaproveita o LogtoManagement do AuthModule). */
@Module({
  imports: [AuthModule],
  controllers: [GestaoUsuariosController],
  providers: [
    { provide: GestaoUsuariosRepositorio, useClass: GestaoUsuariosRepositorioLogto },
    GestaoUsuariosService,
  ],
})
export class GestaoUsuariosModule {}
