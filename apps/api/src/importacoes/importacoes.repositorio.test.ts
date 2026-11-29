// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { afterAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { ImportacoesRepositorioDrizzle } from './importacoes.repositorio';

describeComBanco('ImportacoesRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new ImportacoesRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('registra, aplica relação de veículos e orçamento (upsert)', async () => {
    const agora = new Date();
    const s = sufixo();
    const imp = await repo.registrar(
      {
        fonte: 'planilha_frota',
        situacao: 'importada',
        arquivoNome: `teste-${s}.xlsx`,
        sha256: s.padEnd(64, '0'),
        competencia: null,
        linhasTotal: 1,
        linhasValidas: 1,
        linhasErro: 0,
        erros: [],
        enviadoPor: 'teste',
      },
      agora,
    );
    expect(await repo.porId(imp.id)).toMatchObject({ arquivoNome: `teste-${s}.xlsx` });
    expect(await repo.jaImportado(imp.sha256)).toMatchObject({ id: imp.id });
    expect(
      (await repo.listar({ fonte: 'planilha_frota', limite: 5, offset: 0 })).length,
    ).toBeGreaterThan(0);

    const letra = () => String.fromCharCode(65 + Math.floor(Math.random() * 26));
    const placa = `TS${letra()}${Math.floor(Math.random() * 10)}${letra()}${String(Math.floor(Math.random() * 100)).padStart(2, '0')}`;
    const linha = {
      aba: 'Tratormáq',
      linha: 2,
      empresa: 'tratormaq' as const,
      placa,
      filialTexto: 'Tapurah - Oficina',
      cidade: 'Tapurah',
      departamento: 'oficina' as const,
      sinistrado: false,
      condutor: { nome: 'Pessoa Inexistente', cnh: '99999999999', cnhValidade: null },
      contrato: 'locacao_americas' as const,
      uso: 'individual' as const,
      tipo: null,
      marca: null,
      modelo: null,
      ano: null,
    };
    const r1 = await repo.aplicarRelacaoVeiculos([linha], imp.id, agora);
    expect(r1).toMatchObject({ criados: 1, atualizados: 0 });
    expect(r1.avisos.join(' ')).toContain('CNH final 9999');
    const r2 = await repo.aplicarRelacaoVeiculos(
      [{ ...linha, sinistrado: true, condutor: null, uso: 'coletivo' }],
      imp.id,
      agora,
    );
    expect(r2).toMatchObject({ criados: 0, atualizados: 1 });
    const [v] =
      await conexao.sql`select situacao, uso, condutor_id from veiculos where placa = ${placa}`;
    expect(v).toMatchObject({ situacao: 'sinistrado', uso: 'coletivo', condutor_id: null });
    const [c] =
      await conexao.sql`select count(*)::int n from contratos c join veiculos v on v.id = c.veiculo_id where v.placa = ${placa}`;
    expect(c!.n).toBe(1);

    const [filial] =
      await conexao.sql`select id from filiais where cidade = 'Lucas do Rio Verde' limit 1`;
    expect(await repo.filialExiste(filial!.id)).toBe(true);
    // o banco de teste é o seed (simulado): sem frota do Prime, a planilha de frota é aceita
    const [prime] =
      await conexao.sql`select (exists (select 1 from veiculos where origem_dado = 'prime_anonimizado') or exists (select 1 from condutores where origem_dado = 'prime_anonimizado')) as tem`;
    expect(await repo.temDadosPrime()).toBe(prime!.tem);
    const orc = {
      aba: 'Frota',
      linha: 5,
      competencia: new Date(Date.UTC(2031, 0, 1)),
      area: `teste_${s}`,
      areaNome: 'Área teste',
      categoria: 'arla' as const,
      origem: 'cartao_prime' as const,
      previsto: 10 as number | null,
      realizado: null as number | null,
    };
    expect(await repo.aplicarOrcamento([orc], filial!.id, imp.id, 'teste', agora)).toMatchObject({
      criados: 1,
    });
    expect(
      await repo.aplicarOrcamento([{ ...orc, previsto: 20 }], filial!.id, imp.id, 'teste', agora),
    ).toMatchObject({
      atualizados: 1,
    });
    // reimportar só o realizado não apaga o previsto
    await repo.aplicarOrcamento(
      [{ ...orc, previsto: null, realizado: 7 }],
      filial!.id,
      imp.id,
      'teste',
      agora,
    );
    const [gravado] = await conexao.sql`
      select o.previsto::float as previsto, o.realizado::float as realizado, o.simulado
      from orcamentos o join subunidades s on s.id = o.centro_custo_id
      where s.codigo = ${`teste_${s}`}`;
    expect(gravado).toMatchObject({ previsto: 20, realizado: 7, simulado: false });
  });
});
