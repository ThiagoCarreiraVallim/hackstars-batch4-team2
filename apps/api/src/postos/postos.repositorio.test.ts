import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { PostosRepositorioDrizzle, ordenarPorPreco, ultimosPrecos } from './postos.repositorio';
import { filtrosPostosSchema, type PostoResposta } from './postos.schema';

describe('último preço e ordenação', () => {
  const t = (h: number) => new Date(Date.UTC(2026, 10, 28, h));
  it('fica com o preço mais recente de cada produto', () => {
    const r = ultimosPrecos([
      { postoId: 'a', produto: 'gasolina', preco: 6.5, atualizadoEm: t(8), origem: 'rpa' },
      { postoId: 'a', produto: 'gasolina', preco: 6.3, atualizadoEm: t(10), origem: 'rpa' },
      { postoId: 'a', produto: 'etanol', preco: 4.5, atualizadoEm: t(9), origem: 'rpa' },
      { postoId: 'b', produto: 'gasolina', preco: 6.1, atualizadoEm: t(7), origem: 'rpa' },
    ]);
    expect(r.get('a')).toEqual([
      { produto: 'etanol', preco: 4.5, atualizadoEm: t(9), origem: 'rpa' },
      { produto: 'gasolina', preco: 6.3, atualizadoEm: t(10), origem: 'rpa' },
    ]);
    expect(r.get('b')).toHaveLength(1);
  });

  it('preço manual vence o do RPA só quando é mais recente', () => {
    const r = ultimosPrecos([
      { postoId: 'a', produto: 'diesel', preco: 6.2, atualizadoEm: t(8), origem: 'rpa' },
      { postoId: 'a', produto: 'diesel', preco: 5.99, atualizadoEm: t(9), origem: 'manual' },
      { postoId: 'a', produto: 'etanol', preco: 4.1, atualizadoEm: t(7), origem: 'manual' },
      { postoId: 'a', produto: 'etanol', preco: 4.3, atualizadoEm: t(11), origem: 'rpa' },
    ]);
    expect(r.get('a')).toEqual([
      { produto: 'diesel', preco: 5.99, atualizadoEm: t(9), origem: 'manual' },
      { produto: 'etanol', preco: 4.3, atualizadoEm: t(11), origem: 'rpa' },
    ]);
  });

  it('com produto, mais barato primeiro e quem não vende por último', () => {
    const p = (id: string, preco?: number) =>
      ({
        id,
        precos: preco ? [{ produto: 'gasolina', preco, atualizadoEm: t(1) }] : [],
      }) as unknown as PostoResposta;
    const lista = [p('caro', 6.9), p('sem'), p('barato', 6.1)];
    expect(ordenarPorPreco(lista, 'gasolina').map((x) => x.id)).toEqual(['barato', 'caro', 'sem']);
    expect(ordenarPorPreco(lista)).toBe(lista);
  });
});

// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
describeComBanco('PostosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new PostosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());
  const f = (x: Record<string, unknown> = {}) => filtrosPostosSchema.parse(x);

  it('postos do seed com preços e contagem de abastecimentos', async () => {
    const todos = await repo.listar(f());
    expect(todos.length).toBeGreaterThan(0);
    expect(todos.some((p) => p.precos.length > 0)).toBe(true);
    const sinop = await repo.listar(f({ cidade: 'sinop', produto: 'gasolina' }));
    expect(sinop.every((p) => p.cidade === 'Sinop')).toBe(true);
    const um = await repo.porId(todos[0]!.id);
    expect(um?.cnpj).toBe(todos[0]!.cnpj);
    expect(await repo.porId('00000000-0000-4000-8000-000000000999')).toBeNull();
    expect(await repo.listar(f({ busca: 'nao-existe-posto' }))).toEqual([]);
  });

  it('corrige o posto e o preço manual vira o vigente', async () => {
    const [alvo] = await repo.listar(f());
    const agora = new Date();
    const depois = await repo.corrigir(
      alvo!.id,
      { distanciaKm: 4.2, selo: 'boa' },
      [{ produto: 'diesel', preco: 5.555 }],
      agora,
    );
    expect(depois).toMatchObject({ distanciaKm: 4.2, selo: 'boa' });
    expect(depois!.precos.find((p) => p.produto === 'diesel')).toEqual({
      produto: 'diesel',
      preco: 5.555,
      atualizadoEm: agora,
      origem: 'manual',
    });
    expect(await repo.corrigir('00000000-0000-4000-8000-000000000999', {}, [], agora)).toBeNull();
  });

  it('preço vigente por posto e produto, com filtro de cidade e produto', async () => {
    const todos = await repo.precosVigentes({});
    expect(todos.length).toBeGreaterThan(0);
    const chaves = todos.map((l) => `${l.postoId}:${l.produto}`);
    expect(new Set(chaves).size).toBe(chaves.length);
    const sinop = await repo.precosVigentes({ cidade: 'sinop', produto: 'gasolina' });
    expect(sinop.every((l) => l.cidade === 'Sinop' && l.produto === 'gasolina')).toBe(true);
  });
});
