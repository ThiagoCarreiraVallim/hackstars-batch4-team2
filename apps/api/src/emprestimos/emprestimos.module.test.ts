import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { AvisosEmprestimo, AvisosEmprestimoAgente } from './avisos.port';
import { ChecklistsDoEmprestimo, ChecklistsDoEmprestimoNest } from './checklists.port';
import { EmprestimosModule } from './emprestimos.module';
import { EmprestimosRepositorio, EmprestimosRepositorioDrizzle } from './emprestimos.repositorio';
import { EmprestimosService } from './emprestimos.service';

describe('EmprestimosModule', () => {
  it('liga o service ao Drizzle, ao checklist do módulo checklists e ao agente', async () => {
    const modulo = await compilarModulo(EmprestimosModule);
    expect(modulo.get(EmprestimosRepositorio)).toBeInstanceOf(EmprestimosRepositorioDrizzle);
    expect(modulo.get(ChecklistsDoEmprestimo)).toBeInstanceOf(ChecklistsDoEmprestimoNest);
    expect(modulo.get(AvisosEmprestimo)).toBeInstanceOf(AvisosEmprestimoAgente);
    expect(modulo.get(EmprestimosService)).toBeInstanceOf(EmprestimosService);
    await modulo.close();
  });
});
