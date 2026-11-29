// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { veiculos } from '@frota/db';
import { eq } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { FichaVeiculoRepositorioDrizzle, filtroEscopo, paraCrlv } from './ficha.repositorio';

const HILUX = 'c1000000-0000-4000-8000-000000000001';
const POLO = 'c1000000-0000-4000-8000-000000000005';
const JOAO = 'c0000000-0000-4000-8000-000000000001';
const CARLOS = 'c0000000-0000-4000-8000-000000000003';
const ANO_PASSADO = new Date('2025-01-01T00:00:00Z');

describe('filtroEscopo', () => {
  it('sem restrição = sem filtro; com restrição = IN por campo', () => {
    expect(filtroEscopo({})).toBeUndefined();
    const onde = filtroEscopo({ filialIds: ['f1'], departamentoIds: ['d1', 'd2'] })!;
    const q = new PgDialect().sqlToQuery(onde);
    expect(q.sql).toContain('in ($1)');
    expect(q.params).toEqual(['f1', 'd1', 'd2']);
  });
});

describe('paraCrlv', () => {
  it('liberado nulo vira false e placa nula vira vazia', () => {
    const d = paraCrlv({
      id: 'x',
      veiculoId: 'v',
      placa: null,
      vencimento: null,
      exercicio: null,
      url: null,
      sha256: null,
      mimetype: null,
      enviadoEm: null,
      liberadoCondutor: null,
    });
    expect(d).toMatchObject({ liberadoCondutor: false, placa: '' });
  });
});

describeComBanco('FichaVeiculoRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new FichaVeiculoRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('lista base com filial, departamento e contrato; filtra por busca e escopo', async () => {
    const todos = await repo.listarBase({}, {});
    const hilux = todos.find((v) => v.id === HILUX)!;
    expect(hilux).toMatchObject({ placa: 'RQX1A23', filialNome: expect.any(String) });
    expect(typeof hilux.capacidadeTanqueL).toBe('number');
    const busca = await repo.listarBase({ busca: 'hilux' }, {});
    expect(busca.every((v) => v.modelo.toLowerCase().includes('hilux'))).toBe(true);
    expect(await repo.listarBase({}, { filialIds: [] })).toEqual([]);
    expect(await repo.base('00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('vínculos, leituras, revisões, intervalos e CRLV numa consulta por tabela', async () => {
    const vinculos = await repo.vinculos([HILUX, POLO]);
    expect(vinculos.filter((v) => v.veiculoId === HILUX).map((v) => v.pessoaId)).toContain(JOAO);
    expect(await repo.vinculos([])).toEqual([]);
    const leituras = await repo.leituras([HILUX, POLO], ANO_PASSADO);
    expect(leituras.every((l) => typeof l.km === 'number')).toBe(true);
    expect(Array.isArray(await repo.kmProgramados([HILUX, POLO]))).toBe(true);
    expect(Array.isArray(await repo.intervalos())).toBe(true);
    const [crlv] = await repo.crlvs([HILUX]);
    expect(crlv).toMatchObject({ veiculoId: HILUX, exercicio: '2026' });
    expect(await repo.abastecimentos(POLO, ANO_PASSADO)).not.toHaveLength(0);
  });

  it('condutores da ficha com telefones e contagens; eventos da linha do tempo', async () => {
    const lista = await repo.condutoresFicha(HILUX, ANO_PASSADO);
    const joao = lista.find((c) => c.pessoaId === JOAO)!;
    expect(joao.principal).toBe(true);
    expect(joao.telefones.length).toBeGreaterThan(0);
    expect(typeof joao.checklists90d).toBe('number');
    const eventos = await repo.eventos(POLO, 5);
    expect(eventos.some((e) => e.tipo === 'abastecimento')).toBe(true);
    expect(await repo.pessoas([JOAO])).toEqual([{ id: JOAO, ativo: true }]);
  });

  it('substitui condutores mantendo o espelho e volta ao estado do seed', async () => {
    const agora = new Date();
    const antes = await repo.substituirCondutores(HILUX, [CARLOS, JOAO], CARLOS, 'teste', agora);
    expect(antes).toEqual(expect.arrayContaining([JOAO, CARLOS]));
    let v = await repo.vinculos([HILUX]);
    expect(v.find((x) => x.principal)?.pessoaId).toBe(CARLOS);
    expect(await repo.base(HILUX)).toBeTruthy();
    await repo.substituirCondutores(HILUX, [JOAO, CARLOS], JOAO, 'teste', agora);
    v = await repo.vinculos([HILUX]);
    expect(v.find((x) => x.principal)?.pessoaId).toBe(JOAO);
    expect(v).toHaveLength(2);
  });

  it('CRLV: salva, libera e revoga em veiculos.crlv_disponivel; intervalo faz upsert', async () => {
    const [atual] = await repo.crlvs([HILUX]);
    const agora = new Date();
    const salvo = await repo.salvarCrlv({
      id: atual!.id,
      veiculoId: HILUX,
      vencimento: new Date('2027-10-31T00:00:00Z'),
      exercicio: '2026',
      url: 'documentos/teste/abc.pdf',
      sha256: 'a'.repeat(64),
      mimetype: 'application/pdf',
      enviadoEm: agora,
      liberadoCondutor: false,
    });
    expect(salvo).toMatchObject({
      url: 'documentos/teste/abc.pdf',
      liberadoCondutor: false,
      placa: expect.any(String),
    });
    expect((await repo.liberarCrlv(HILUX, true, agora)).liberadoCondutor).toBe(true);
    const [v] = await conexao.db
      .select({ crlvDisponivel: veiculos.crlvDisponivel })
      .from(veiculos)
      .where(eq(veiculos.id, HILUX));
    expect(v?.crlvDisponivel).toBe(true);
    expect((await repo.liberarCrlv(HILUX, false, agora)).liberadoCondutor).toBe(false);
    const i1 = await repo.salvarIntervalo(
      { marca: 'Teste', modelo: 'Modelo X', intervaloKm: 5000 },
      'teste',
      agora,
    );
    const i2 = await repo.salvarIntervalo(
      { marca: 'Teste', modelo: 'Modelo X', intervaloKm: 7000 },
      'teste',
      agora,
    );
    expect(i2).toMatchObject({ id: i1.id, intervaloKm: 7000 });
  });
});
