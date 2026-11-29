import { describe, expect, it, vi } from 'vitest';
import type { AntesDepoisRepositorio } from './antes-depois.repositorio';
import { AntesDepoisService } from './antes-depois.service';

const AGORA = new Date('2026-11-25T16:00:00Z');
const AREA = { filialIds: ['f1'], incluirSemDepartamento: false, vazio: false };

describe('AntesDepoisService', () => {
  it('lê veículos da área, entregas da janela e chamados de 30 dias', async () => {
    const repo = {
      veiculos: vi.fn().mockResolvedValue([{ id: 'v1', simulado: false }]),
      checklists: vi.fn().mockResolvedValue([
        {
          veiculoId: 'v1',
          criadoEm: new Date('2026-11-18T14:00:00Z'),
          prazoSituacao: 'no_prazo',
          aprovacaoAte: null,
          simulado: false,
        },
      ]),
      chamados: vi.fn().mockResolvedValue([]),
    };
    const politica = new Date('2026-12-01T04:00:00Z');
    const servico = new AntesDepoisService(repo as unknown as AntesDepoisRepositorio, {
      CHECKLIST_POLITICA_INICIO: politica,
    });
    const r = await servico.indicadores(AREA, AGORA);
    expect(repo.veiculos).toHaveBeenCalledWith(AREA);
    expect(repo.checklists).toHaveBeenCalledWith(['v1'], new Date('2026-11-04T16:00:00Z'));
    expect(repo.chamados).toHaveBeenCalledWith(AREA, new Date('2026-10-26T16:00:00Z'), AGORA);
    expect(r.checklistsEmDia).toEqual({ emDia: 1, total: 1, pct: 100 });
    expect(r.chamadosNoPrazo).toEqual({ noPrazo: 0, total: 0, pct: null });
    expect(r.simulado).toBe(false);
  });
});
