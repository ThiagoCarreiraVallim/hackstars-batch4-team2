// Postgres real num banco descartável (DATABASE_URL_TESTE): a versão nova desativa a do seed,
// e os outros testes leem o modelo vigente do banco compartilhado. Sem a variável: skipped.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { criarBancoDescartavel, describeComBanco } from '../__fixtures__/banco';
import { ChecklistModelosRepositorioDrizzle } from '../checklists/checklist-modelos.repositorio';
import {
  RESUMO_VERSAO_INICIAL,
  ChecklistVersoesRepositorioDrizzle,
} from './checklist-versoes.repositorio';
import { novaVersaoSchema } from './checklist-versoes.schema';
import { ChecklistVersoesService } from './checklist-versoes.service';

/** Id fixo do modelo C1 do seed (packages/db/src/seed-checklist.ts). */
const MODELO_C1_ID = '7c000000-0000-4000-8000-000000000001';

describeComBanco('ChecklistVersoesRepositorioDrizzle (Postgres real)', () => {
  let banco: Awaited<ReturnType<typeof criarBancoDescartavel>>;
  let conexao: ReturnType<Awaited<ReturnType<typeof criarBancoDescartavel>>['conectar']>;
  let repo: ChecklistVersoesRepositorioDrizzle;

  beforeAll(async () => {
    banco = await criarBancoDescartavel('checklist_versoes');
    conexao = banco.conectar();
    repo = new ChecklistVersoesRepositorioDrizzle(conexao.db);
  }, 120_000);
  afterAll(async () => {
    await conexao?.sql.end();
    await banco?.descartar();
  });

  it('lê o C1 do seed, grava a versão 2 numa transação e mantém os checklists na 1', async () => {
    const v1 = (await repo.vigente())!;
    expect(v1).toMatchObject({ id: MODELO_C1_ID, versao: 1, codigo: 'c1-semanal' });
    expect(v1.fotos.find((f) => f.posicao === 'painel_hodometro')).toBeDefined();
    expect(await repo.versoes('c1-semanal')).toEqual([
      expect.objectContaining({ versao: 1, resumo: [RESUMO_VERSAO_INICIAL] }),
    ]);
    const [antes] = await conexao.sql`
      select count(*)::int as n from checklists where modelo_id = ${MODELO_C1_ID}`;

    const servico = new ChecklistVersoesService(repo);
    const traseira = v1.fotos.find((f) => f.posicao === 'traseira')!;
    const pneus = v1.itens.find((i) => i.codigo === 'pneus_bom_estado')!;
    const v2 = await servico.novaVersao(
      v1.id,
      novaVersaoSchema.parse({
        versaoBase: 1,
        fotos: [{ id: traseira.id, ativo: false }],
        perguntas: [
          { id: pneus.id, rotulo: pneus.rotulo, ativo: true, abreChamado: false },
          {
            rotulo: 'Cheiro de queimado?',
            ativo: true,
            abreChamado: true,
            categoriaChamado: 'Motor',
          },
        ],
      }),
      'sub-teste',
    );
    expect(v2.versao).toBe(2);
    expect(v2.fotos.find((f) => f.posicao === 'traseira')?.ativo).toBe(false);
    expect(v2.perguntas.find((p) => p.codigo === 'pneus_bom_estado')).toMatchObject({
      abreChamado: false,
      respostaProblema: 'nao',
    });
    expect(v2.perguntas.find((p) => p.codigo === 'cheiro_de_queimado')).toMatchObject({
      abreChamado: true,
      categoriaChamado: 'Motor',
    });

    // a leitura do PWA/agente (GET /checklist-modelos/vigente) já vê a versão nova
    const vigentePwa = await new ChecklistModelosRepositorioDrizzle(conexao.db).vigente();
    expect(vigentePwa).toMatchObject({ id: v2.id, versao: 2 });
    expect(vigentePwa!.fotos.some((f) => f.posicao === 'traseira')).toBe(false);
    expect(vigentePwa!.perguntas.find((p) => p.codigo === 'pneus_bom_estado')).toMatchObject({
      problemaQuando: 'nao',
      abreChamado: false,
    });

    const [modelos] = await conexao.sql`
      select count(*) filter (where ativo)::int as ativos, count(*)::int as total
      from checklist_modelos where codigo = 'c1-semanal'`;
    expect(modelos).toEqual({ ativos: 1, total: 2 });
    const [depois] = await conexao.sql`
      select count(*)::int as n from checklists where modelo_id = ${MODELO_C1_ID}`;
    expect(depois!.n).toBe(antes!.n);
    const [auditoria] = await conexao.sql`
      select ator_id, dados from audit_log
      where acao = 'checklist_modelo.versionado' and entidade_id = ${v2.id}`;
    expect(auditoria).toMatchObject({
      ator_id: 'sub-teste',
      dados: { codigo: 'c1-semanal', de: { versao: 1 }, para: { versao: 2 } },
    });
    const historico = await repo.versoes('c1-semanal');
    expect(historico.map((v) => [v.versao, v.ativo])).toEqual([
      [2, true],
      [1, false],
    ]);
    expect(historico[0]!.resumo).toEqual([
      'Foto desligada: Traseira',
      'Pergunta nova: Cheiro de queimado?',
      'Pergunta alterada: Pneus em bom estado?',
    ]);

    // a v1 não é mais a ativa: gravar de novo a partir dela é conflito
    const plano = { anteriorId: v1.id, versaoBase: 1 } as Parameters<typeof repo.criarVersao>[0];
    expect(await repo.criarVersao(plano, { atorId: 't', acao: 'x', entidade: 'x' })).toBe(
      'conflito',
    );
    expect(await repo.porId('00000000-0000-4000-8000-000000000000')).toBeNull();
    expect(await repo.versoes('nao-existe')).toEqual([]);
  });
});
