import { describe, expect, it } from 'vitest';
import { aplicarEscopoSeed, departamentoPorPessoa, pessoasPorDepartamento } from './seed-escopo';
import { gerarSeed } from './seed';

describe('departamentoPorPessoa', () => {
  it('usa o departamento do veículo fixo quando é único', () => {
    const mapa = departamentoPorPessoa([
      { condutorId: 'p1', departamentoId: 'd1' },
      { condutorId: 'p1', departamentoId: 'd1' },
      { condutorId: 'p2', departamentoId: 'd2' },
    ]);
    expect(Object.fromEntries(mapa)).toEqual({ p1: 'd1', p2: 'd2' });
  });

  it('ignora pessoa com departamentos diferentes, sem departamento ou veículo coletivo', () => {
    const mapa = departamentoPorPessoa([
      { condutorId: 'p1', departamentoId: 'd1' },
      { condutorId: 'p1', departamentoId: 'd2' },
      { condutorId: 'p2', departamentoId: null },
      { condutorId: 'p3', departamentoId: 'd3' },
      { condutorId: 'p3', departamentoId: null },
      { condutorId: null, departamentoId: 'd4' },
    ]);
    expect(mapa.size).toBe(0);
  });
});

describe('pessoasPorDepartamento', () => {
  it('agrupa as pessoas pelo departamento', () => {
    const grupos = pessoasPorDepartamento(
      new Map([
        ['p1', 'd1'],
        ['p2', 'd1'],
        ['p3', 'd2'],
      ]),
    );
    expect(Object.fromEntries(grupos)).toEqual({ d1: ['p1', 'p2'], d2: ['p3'] });
  });
});

describe('aplicarEscopoSeed', () => {
  it('atualiza uma vez por departamento e devolve quantas pessoas', async () => {
    const chamadas: unknown[] = [];
    const tx = {
      update: () => ({
        set: (v: { departamentoId: string }) => ({
          where: () => {
            chamadas.push(v.departamentoId);
            return Promise.resolve();
          },
        }),
      }),
    };
    const dados = gerarSeed();
    const total = await aplicarEscopoSeed(tx, dados);
    const comCondutor = dados.veiculos.filter((v) => v.condutorId && v.departamentoId).length;
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(comCondutor);
    expect(chamadas.length).toBeLessThanOrEqual(8);
    expect(new Set(chamadas).size).toBe(chamadas.length);
  });
});
