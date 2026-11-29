import { estadoBloqueioCartao, situacaoChecklistSemanal } from '@frota/domain';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './client';
import { gerarSeed } from './seed';
import {
  STATUS_SEMANAL_SEED,
  VEICULOS_SEMANAL,
  aplicarSeedChecklistSemanal,
  gerarChecklistSemanal,
} from './seed-checklist-semanal';

const base = gerarSeed();
const mt = (local: string) => new Date(`${local}:00-04:00`);

function statusDe(agora: Date) {
  const dados = gerarChecklistSemanal(base, agora);
  return Object.fromEntries(
    STATUS_SEMANAL_SEED.map((s) => {
      const c = dados.checklists.find((x) => x.veiculoId === VEICULOS_SEMANAL[s].id)!;
      const emAprovacao = c.prazoSituacao === 'em_aprovacao';
      const situacao = situacaoChecklistSemanal({
        entreguesEm: emAprovacao ? [] : [c.criadoEm!],
        pendente: emAprovacao
          ? { enviadoEm: c.criadoEm!, aprovacaoAte: c.aprovacaoAte! }
          : undefined,
        agora,
      });
      return [s, situacao.status];
    }),
  );
}

describe('seed do checklist semanal (simulado)', () => {
  it('um veículo em cada status numa quarta-feira', () => {
    expect(statusDe(mt('2026-12-02T10:00'))).toEqual({
      entregue: 'entregue',
      pendente: 'pendente',
      bloqueado: 'bloqueado',
      em_aprovacao: 'em_aprovacao',
    });
  });

  it('segunda 00:30: a entrega de "entregue" não passa de agora nem sai da semana', () => {
    const agora = mt('2026-11-30T00:30');
    const dados = gerarChecklistSemanal(base, agora);
    const entregue = dados.checklists[0]!;
    expect(entregue.realizadoEm!.getTime()).toBeLessThanOrEqual(agora.getTime());
    expect(statusDe(agora).entregue).toBe('entregue');
  });

  it('no sábado não há "pendente": a entrega que cobre o prazo já é desta semana', () => {
    expect(statusDe(mt('2026-12-05T10:00')).pendente).toBe('entregue');
  });

  it('cartão travado por checklist nos bloqueados, placas fictícias e tudo simulado', () => {
    const dados = gerarChecklistSemanal(base, mt('2026-12-02T10:00'));
    const bloqueado = dados.veiculos.find((v) => v.id === VEICULOS_SEMANAL.bloqueado.id)!;
    expect(bloqueado.cartaoMotivo).toBe(
      '[checklist] Checklist semanal não entregue até sexta, 27/11 às 17:00',
    );
    expect(
      estadoBloqueioCartao({ status: bloqueado.cartaoStatus!, motivo: bloqueado.cartaoMotivo! }),
    ).toBe('bloqueado_checklist');
    const placasSeed = new Set(base.veiculos.map((v) => v.placa));
    for (const v of dados.veiculos) {
      expect(placasSeed.has(v.placa)).toBe(false);
      expect(v.simulado).toBe(true);
      expect(v.codigoPrime).toBeGreaterThan(9_000_000);
    }
    expect(dados.checklists.every((c) => c.simulado)).toBe(true);
  });

  it('sem a filial Sinop no seed, falha com mensagem clara', () => {
    expect(() => gerarChecklistSemanal({ filiais: [], departamentos: [] }, new Date())).toThrow(
      /Sinop/,
    );
  });

  it('aplica com ON CONFLICT DO UPDATE (rodar de novo recoloca no status)', async () => {
    const conflitos: string[] = [];
    const tx = {
      insert: vi.fn(() => ({
        values: () => ({
          onConflictDoUpdate: (o: { set: Record<string, unknown> }) => {
            conflitos.push(Object.keys(o.set).join(','));
            return Promise.resolve();
          },
        }),
      })),
    };
    await aplicarSeedChecklistSemanal(tx as unknown as Db, base, mt('2026-12-02T10:00'));
    expect(tx.insert).toHaveBeenCalledTimes(2);
    expect(conflitos[1]).toContain('prazoSituacao');
  });
});
