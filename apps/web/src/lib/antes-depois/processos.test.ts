import { describe, expect, it } from 'vitest';
import { PROCESSOS, processoPorId } from './processos';

describe('comparativo de processos', () => {
  it('três processos; "hoje" tem mais passos que "depois"; padrão = fechamento', () => {
    expect(PROCESSOS.map((p) => p.id)).toEqual(['fechamento', 'checklist', 'atendimento']);
    for (const p of PROCESSOS) {
      expect(p.hoje.passos.length).toBeGreaterThan(p.depois.passos.length);
    }
    expect(processoPorId('checklist').rotulo).toBe('Checklist');
    expect(processoPorId('xpto').id).toBe('fechamento');
    expect(processoPorId(undefined).id).toBe('fechamento');
  });
});
