// F04/C2: POST /checklists no prazo x depois do prazo (service, com dublês e fetch falso).
import { describe, expect, it, vi } from 'vitest';
import { ArmazenamentoMemoria } from '../__fixtures__/armazenamento';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { GESTORA, montarSemanal } from '../__fixtures__/checklist-semanal';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import type { AuditoriaService } from '../core/auditoria.service';
import { ChecklistsService } from './checklists.service';
import { criarChecklistSchema } from './checklists.schema';

const mt = (local: string) => new Date(`${local}:00-04:00`);

function montar() {
  const m = montarSemanal();
  const servico = new ChecklistsService(
    m.checklists,
    new EvidenciasService(new ArmazenamentoMemoria()),
    { registrar: m.registrar } as unknown as AuditoriaService,
    m.servico,
  );
  m.repo.usuarios.set(VEICULOS.strada, [{ pessoaId: PESSOAS.maria, nome: 'Condutora Simulada' }]);
  m.repo.fones.set(PESSOAS.maria, '+5566999990002').set(GESTORA.pessoaId, '+5566999990010');
  return { ...m, ck: servico };
}

const corpo = (veiculoId: string = VEICULOS.strada) =>
  criarChecklistSchema.parse({ veiculoId, condutorId: PESSOAS.maria });

describe('recebimento do checklist semanal', () => {
  it('no prazo: no_prazo e libera o cartão travado por checklist', async () => {
    const m = montar();
    // entrega na semana anterior (marcada como no prazo): o prazo de 27/11 está em dia
    const antigo = (await m.ck.registrar(corpo(), 'x', mt('2026-11-24T09:00'))) as { id: string };
    Object.assign(
      m.checklists.linhas.find((c) => c.id === antigo.id)!,
      {
        prazoSituacao: 'no_prazo',
        aprovacaoAte: null,
      },
    );
    m.agente.enviarNotificacoes.mockClear();
    const strada = m.checklists.veiculos[1]!;
    expect(strada.cartaoStatus).toBe('bloqueado');
    const r = (await m.ck.registrar(corpo(), 'sub-maria', mt('2026-12-01T09:00'))) as {
      prazoSituacao: string;
      aprovacaoAte: Date | null;
      liberacao: unknown;
    };
    expect(r).toMatchObject({ prazoSituacao: 'no_prazo', aprovacaoAte: null });
    expect(r.liberacao).toMatchObject({ cartao: 'liberado' });
    expect(strada.cartaoStatus).toBe('liberado');
    expect(m.checklists.eventos.at(-1)).toMatchObject({ acao: 'liberar', sucesso: true });
    expect(m.agente.enviarNotificacoes).not.toHaveBeenCalled();
  });

  it('depois do prazo: em_aprovacao por 10 min, sem liberar, aviso C1 e auditoria', async () => {
    const m = montar();
    const agora = mt('2026-12-05T10:00'); // sábado, sem entrega na semana
    const r = (await m.ck.registrar(
      { ...corpo(), realizadoEm: mt('2026-12-04T09:00') }, // data do PWA não conta
      'sub-maria',
      agora,
    )) as { id: string; prazoSituacao: string; aprovacaoAte: Date; liberacao: unknown };
    expect(r.prazoSituacao).toBe('em_aprovacao');
    expect(r.aprovacaoAte).toEqual(mt('2026-12-05T10:10'));
    expect(r.liberacao).toMatchObject({ cartao: 'mantido', prime: false });
    expect(m.checklists.veiculos[1]!.cartaoStatus).toBe('bloqueado');
    expect(m.checklists.eventos).toEqual([]);
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'checklist.em_aprovacao', entidadeId: r.id }),
    );
    const itens = m.agente.enviarNotificacoes.mock.calls[0]![0] as { idEvento: string }[];
    expect(itens.map((i) => i.idEvento).sort()).toEqual(
      [
        `checklist_em_aprovacao:${r.id}:${PESSOAS.maria}`,
        `checklist_em_aprovacao:${r.id}:${GESTORA.pessoaId}`,
      ].sort(),
    );
    expect(itens[0]).toMatchObject({
      tipo: 'checklist_em_aprovacao',
      dados: {
        placa: 'SBR2C34',
        prazo: '2026-12-04T21:00:00.000Z',
        aprovacao_ate: '2026-12-05T14:10:00.000Z',
      },
    });

    // reenvio 5 min depois herda o mesmo aprovacaoAte
    const de_novo = (await m.ck.registrar(corpo(), 'sub-maria', mt('2026-12-05T10:05'))) as {
      aprovacaoAte: Date;
    };
    expect(de_novo.aprovacaoAte).toEqual(r.aprovacaoAte);
  });

  it('sem AGENTE_NOTIFICACAO_TOKEN: avisos pulados, nada reservado, checklist gravado', async () => {
    const m = montarSemanal({ agente: { configurado: false, enviarNotificacoes: vi.fn() } });
    const ck = new ChecklistsService(
      m.checklists,
      new EvidenciasService(new ArmazenamentoMemoria()),
      { registrar: m.registrar } as unknown as AuditoriaService,
      m.servico,
    );
    m.repo.usuarios.set(VEICULOS.strada, [{ pessoaId: PESSOAS.maria, nome: 'Simulada' }]);
    await ck.registrar(corpo(), 'x', mt('2026-12-05T10:00'));
    expect(m.repo.avisos.size).toBe(0);
    expect(m.checklists.linhas).toHaveLength(1);
  });
});
