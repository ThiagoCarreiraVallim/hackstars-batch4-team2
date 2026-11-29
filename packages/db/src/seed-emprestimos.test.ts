import { getTableName, type Table } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './client';
import { gerarSeed } from './seed';
import {
  EMPRESTIMOS_SEED_IDS,
  aplicarSeedEmprestimos,
  gerarSeedEmprestimos,
} from './seed-emprestimos';

const base = gerarSeed();

describe('seed de empréstimos (simulado)', () => {
  const dados = gerarSeedEmprestimos(base);

  it('um devolvido com problema novo e um aguardando autorização, tudo simulado', () => {
    expect(dados.emprestimos.map((e) => e.situacao)).toEqual(['devolvido', 'solicitado']);
    expect(dados.emprestimos.every((e) => e.simulado)).toBe(true);
    expect(dados.veiculos.every((v) => v.simulado && v.placa.startsWith('EMP'))).toBe(true);
    expect(dados.historico.every((h) => h.simulado)).toBe(true);
    const [devolvido] = dados.emprestimos;
    expect(devolvido).toMatchObject({
      kmRodados: 398,
      problemasNovos: ['Pneus em bom estado?'],
      saidaNivelCombustivel: 'C',
      devolucaoNivelCombustivel: '1/2',
    });
    expect(devolvido!.devolucaoKm! - devolvido!.saidaKm!).toBe(398);
  });

  it('veículo do Comercial emprestado ao Serviços, dias dentro do limite', () => {
    const comercial = base.departamentos.find((d) => d.codigo === 'comercial')!.id;
    const servicos = base.departamentos.find((d) => d.codigo === 'servicos')!.id;
    for (const e of dados.emprestimos) {
      expect(e.departamentoOrigemId).toBe(comercial);
      expect(e.departamentoDestinoId).toBe(servicos);
      expect(e.dias).toBeGreaterThanOrEqual(1);
      expect(e.dias).toBeLessThanOrEqual(365);
    }
    expect(dados.veiculos.every((v) => v.departamentoId === comercial)).toBe(true);
  });

  it('histórico aponta para os empréstimos do seed', () => {
    const ids = Object.values(EMPRESTIMOS_SEED_IDS.emprestimos);
    expect(dados.historico.every((h) => ids.includes(h.emprestimoId as never))).toBe(true);
  });

  it('sem Sinop/Comercial/Serviços falha', () => {
    expect(() => gerarSeedEmprestimos({ filiais: [], departamentos: [] })).toThrow();
  });

  it('grava veículos, empréstimos e histórico com ON CONFLICT DO NOTHING', async () => {
    const tabelas: string[] = [];
    const conflito = vi.fn().mockResolvedValue(undefined);
    const tx = {
      insert: (t: Table) => {
        tabelas.push(getTableName(t));
        return { values: () => ({ onConflictDoNothing: conflito }) };
      },
    };
    await aplicarSeedEmprestimos(tx as unknown as Db, base);
    expect(tabelas).toEqual(['veiculos', 'emprestimos', 'emprestimos_historico']);
    expect(conflito).toHaveBeenCalledTimes(3);
  });
});
