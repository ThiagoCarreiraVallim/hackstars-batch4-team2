import { Module } from '@nestjs/common';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { ChecklistsModule } from '../checklists/checklists.module';
import { AvisosEmprestimo, AvisosEmprestimoAgente } from './avisos.port';
import { ChecklistsDoEmprestimo, ChecklistsDoEmprestimoNest } from './checklists.port';
import { EmprestimosController } from './emprestimos.controller';
import { EmprestimosRepositorio, EmprestimosRepositorioDrizzle } from './emprestimos.repositorio';
import { EmprestimosService } from './emprestimos.service';

/** F01 (#45): empréstimo de veículo entre departamentos (rotas /emprestimos). */
@Module({
  // storage das fotos do checklist (global no app; importado para quem compila só este módulo)
  imports: [ArmazenamentoModule, ChecklistsModule],
  controllers: [EmprestimosController],
  providers: [
    { provide: EmprestimosRepositorio, useClass: EmprestimosRepositorioDrizzle },
    { provide: ChecklistsDoEmprestimo, useClass: ChecklistsDoEmprestimoNest },
    { provide: AvisosEmprestimo, useClass: AvisosEmprestimoAgente },
    EmprestimosService,
  ],
  exports: [EmprestimosService],
})
export class EmprestimosModule {}
