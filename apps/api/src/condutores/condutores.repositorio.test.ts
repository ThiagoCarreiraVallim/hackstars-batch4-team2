// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { CondutoresRepositorioDrizzle, filtroCnh } from './condutores.repositorio';
import { filtrosCondutoresSchema } from './condutores.schema';

const HOJE = new Date('2026-11-28T00:00:00Z');
const f = (x: Record<string, unknown> = {}) => filtrosCondutoresSchema.parse(x);

describe('filtroCnh', () => {
  it('sem filtro não restringe', () => {
    expect(filtroCnh(f(), HOJE)).toBeUndefined();
    for (const cnh of ['vencida', 'vencendo', 'alerta', 'em_dia']) {
      expect(filtroCnh(f({ cnh }), HOJE)).toBeDefined();
    }
  });
});

describeComBanco('CondutoresRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new CondutoresRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('lista com filial e veículos fixos; filtros de CNH particionam', async () => {
    const todos = await repo.listar(f({ limite: 1000 }), HOJE);
    expect(todos.length).toBeGreaterThan(10);
    const comVeiculo = todos.find((c) => c.veiculos.length > 0)!;
    expect(comVeiculo.filial).toBeTruthy();
    expect(comVeiculo.cpf).toMatch(/^\d{11}$/);

    const contar = async (cnh: string) =>
      (await repo.listar(f({ cnh, limite: 1000 }), HOJE)).length;
    const [vencida, vencendo, alerta, emDia] = await Promise.all(
      ['vencida', 'vencendo', 'alerta', 'em_dia'].map(contar),
    );
    expect(vencida + vencendo).toBe(alerta);
    // cadastro sem validade (o Prime às vezes não traz) não entra em nenhuma situação
    expect(alerta + emDia).toBe(todos.filter((c) => c.cnhValidade).length);
  });

  it('detalhe, busca e filtro por filial', async () => {
    const [primeiro] = await repo.listar(f({ limite: 1 }), HOJE);
    expect(await repo.porId(primeiro!.id)).toMatchObject({ id: primeiro!.id });
    expect(await repo.porId('00000000-0000-4000-8000-000000000000')).toBeNull();
    const busca = await repo.listar(f({ busca: primeiro!.nome.slice(0, 4) }), HOJE);
    expect(busca.map((c) => c.id)).toContain(primeiro!.id);
    const daFilial = await repo.listar(f({ filialId: primeiro!.filialId, ativo: 'true' }), HOJE);
    expect(daFilial.every((c) => c.filialId === primeiro!.filialId && c.ativo)).toBe(true);
  });
});
