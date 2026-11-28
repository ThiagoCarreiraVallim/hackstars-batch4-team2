import { describe, expect, it } from 'vitest';
import { ChecklistPendenteRepository } from './checklist-pendente.repository';

describe('checklist-pendente.repository (mock)', () => {
  it('devolve os condutores simulados no formato da consulta real', async () => {
    const pendentes = await new ChecklistPendenteRepository().listarSemChecklistNaSemana(
      new Date('2026-11-23T04:00:00Z'),
    );
    expect(pendentes).toHaveLength(2);
    for (const p of pendentes) {
      expect(p.telefone).toMatch(/^\d{12,13}$/);
      expect(p.placa).toMatch(/^[A-Z]{3}\d[A-Z\d]\d{2}$/);
      expect(p.ultimoChecklistEm === null || p.ultimoChecklistEm instanceof Date).toBe(true);
    }
  });

  it('devolve cópias: quem chama não altera o mock', async () => {
    const repo = new ChecklistPendenteRepository();
    const [primeiro] = await repo.listarSemChecklistNaSemana(new Date());
    primeiro!.placa = 'XXX0X00';
    const [denovo] = await repo.listarSemChecklistNaSemana(new Date());
    expect(denovo!.placa).toBe('RQX1A23');
  });
});
