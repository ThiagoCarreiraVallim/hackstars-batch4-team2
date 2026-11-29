// Postgres real (DATABASE_URL_TESTE, banco migrado). Sem a variável: skipped.
import { usuarios } from '@frota/db';
import { LAYOUT_PADRAO } from '@frota/domain';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { erroPostgres } from '../comum/pg-erros.filter';
import { DashboardsRepositorioDrizzle, paraDashboard, paraWidget } from './dashboards.repositorio';
import type { WidgetParaGravar } from './dashboards.schema';

/** Código do Postgres dentro do embrulho do Drizzle (em `cause`). */
function codigoPg(erro: unknown): string | undefined {
  let atual = erro as { code?: unknown; cause?: unknown } | undefined;
  for (let i = 0; i < 3 && atual; i++) {
    if (typeof atual.code === 'string') return atual.code;
    atual = atual.cause as typeof atual;
  }
  return undefined;
}

const widget = (x: number, titulo = 'Gastos'): WidgetParaGravar => ({
  ferramenta: 'gastos_por_periodo',
  argumentos: { agrupar: 'filial' },
  kind: 'bars',
  titulo,
  visual: null,
  posicao: { x, y: 0, w: 6, h: 9 },
});

describe('DashboardsRepositorioDrizzle', () => {
  it('é um repositório de dashboards', () => {
    expect(new DashboardsRepositorioDrizzle({} as never)).toBeInstanceOf(
      DashboardsRepositorioDrizzle,
    );
  });

  it('linha → dashboard (layout torto vira o padrão) e → widget (posição junta)', () => {
    const agora = new Date();
    const base = {
      id: 'd',
      usuarioId: 'u',
      nome: 'N',
      compartilhadoCom: ['diretoria' as const],
      criadoEm: agora,
      atualizadoEm: agora,
    };
    expect(paraDashboard({ ...base, layout: { lixo: true } }).layout).toEqual(LAYOUT_PADRAO);
    expect(paraDashboard({ ...base, layout: { ...LAYOUT_PADRAO } }).layout).toEqual(LAYOUT_PADRAO);
    expect(
      paraWidget({
        id: 'w',
        dashboardId: 'd',
        ferramenta: 'f',
        argumentos: {},
        kind: 'metric',
        titulo: 'T',
        visual: null,
        x: 1,
        y: 2,
        w: 3,
        h: 4,
        criadoEm: agora,
        atualizadoEm: agora,
      }).posicao,
    ).toEqual({ x: 1, y: 2, w: 3, h: 4 });
    const linha = {
      id: 'w',
      dashboardId: 'd',
      ferramenta: 'f',
      argumentos: {},
      kind: 'bars',
      titulo: 'T',
      x: 0,
      y: 0,
      w: 6,
      h: 9,
      criadoEm: agora,
      atualizadoEm: agora,
    } as const;
    // #134: o tipo de gráfico salvo, ou null (o padrão do cartão)
    expect(paraWidget({ ...linha, visual: 'pizza' }).visual).toBe('pizza');
    expect(paraWidget({ ...linha, visual: null }).visual).toBeNull();
  });
});

describeComBanco('DashboardsRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new DashboardsRepositorioDrizzle(conexao.db);
  const criados: string[] = [];
  afterAll(async () => {
    // cascata: apaga dashboards e widgets junto
    for (const id of criados) await conexao.db.delete(usuarios).where(eq(usuarios.id, id));
    await conexao.sql.end();
  });

  async function usuario() {
    const [u] = await conexao.db
      .insert(usuarios)
      .values({ logtoId: `teste-dashboard-${sufixo()}` })
      .returning({ id: usuarios.id });
    criados.push(u!.id);
    return u!.id;
  }

  it('cria com widgets, lista os próprios e os compartilhados, conta e acha o mais recente', async () => {
    const dono = await usuario();
    const outro = await usuario();
    const a = await repo.criar(dono, { nome: 'Semana', compartilhadoCom: ['gestor_filial'] }, [
      widget(0),
      widget(6, 'Bloqueios'),
    ]);
    expect(a.widgets.map((w) => w.titulo)).toEqual(['Gastos', 'Bloqueios']);
    expect(a.layout).toEqual(LAYOUT_PADRAO);
    const b = await repo.criar(outro, { nome: 'Do outro', compartilhadoCom: [] }, []);

    const doDono = await repo.listarVisiveis(dono, ['gestao_frota']);
    expect(doDono.map((d) => [d.nome, d.totalWidgets])).toEqual([['Semana', 2]]);
    const doOutro = await repo.listarVisiveis(outro, ['gestor_filial']);
    expect(doOutro.map((d) => d.nome).sort()).toEqual(['Do outro', 'Semana']);
    expect((await repo.listarVisiveis(outro, [])).map((d) => d.id)).toEqual([b.id]);

    expect(await repo.contarDoDono(dono)).toBe(1);
    expect(await repo.nomeEmUso(dono, 'SEMANA')).toBe(true);
    expect(await repo.nomeEmUso(dono, 'semana', a.id)).toBe(false);
    expect((await repo.maisRecenteDoDono(dono))?.id).toBe(a.id);
    expect(await repo.maisRecenteDoDono(await usuario())).toBeNull();

    const erro = await repo
      .criar(dono, { nome: 'semana', compartilhadoCom: [] }, [])
      .catch((e) => e);
    expect(erroPostgres(erro)?.code).toBe('23505');
  });

  it('widgets: acrescenta, move, renomeia, grava a grade e apaga; posição fora da grade não grava', async () => {
    const dono = await usuario();
    const d = await repo.criar(dono, { nome: 'Grade', compartilhadoCom: [] }, []);
    const w = await repo.adicionarWidget(d.id, widget(0));
    expect((await repo.porId(d.id))?.widgets.map((x) => x.id)).toEqual([w.id]);
    expect(
      await repo.atualizarWidget(d.id, w.id, {
        titulo: 'Novo',
        posicao: { x: 6, y: 2, w: 6, h: 4 },
      }),
    ).toMatchObject({ titulo: 'Novo', posicao: { x: 6, y: 2, w: 6, h: 4 } });
    // #134: tipo de gráfico grava e volta ao padrão com null; fora da lista o CHECK recusa
    expect(await repo.atualizarWidget(d.id, w.id, { visual: 'donut' })).toMatchObject({
      visual: 'donut',
      titulo: 'Novo',
    });
    expect((await repo.porId(d.id))?.widgets[0]?.visual).toBe('donut');
    expect((await repo.atualizarWidget(d.id, w.id, { visual: null }))?.visual).toBeNull();
    const visualTorto = await repo
      .atualizarWidget(d.id, w.id, { visual: 'bolha' as never })
      .catch((e: unknown) => e);
    expect(codigoPg(visualTorto)).toBe('23514');
    const outro = await repo.criar(dono, { nome: 'Outro', compartilhadoCom: [] }, []);
    expect(await repo.atualizarWidget(outro.id, w.id, { titulo: 'X' })).toBeNull();
    expect(
      await repo.salvarPosicoes(d.id, [
        { id: w.id, posicao: { x: 0, y: 0, w: 12, h: 3 } },
        { id: '00000000-0000-4000-8000-999999999999', posicao: { x: 0, y: 0, w: 1, h: 1 } },
      ]),
    ).toBe(1);
    expect((await repo.porId(d.id))?.widgets[0]?.posicao).toEqual({ x: 0, y: 0, w: 12, h: 3 });

    const torto = await repo
      .adicionarWidget(d.id, { ...widget(0), posicao: { x: 10, y: 0, w: 6, h: 3 } })
      .catch((e) => e);
    // check_violation (o PgErrosFilter não mapeia: o service já recusa antes com 400)
    expect(codigoPg(torto)).toBe('23514');

    expect(await repo.apagarWidget(outro.id, w.id)).toBe(false);
    expect(await repo.apagarWidget(d.id, w.id)).toBe(true);
    expect(
      await repo.atualizar(d.id, { nome: 'Renomeado', compartilhadoCom: ['diretoria'] }),
    ).toMatchObject({ nome: 'Renomeado', compartilhadoCom: ['diretoria'] });
    expect(await repo.apagar(d.id)).toBe(true);
    expect(await repo.porId(d.id)).toBeNull();
    expect(await repo.atualizar(d.id, { nome: 'x' })).toBeNull();
    expect(await repo.apagar(d.id)).toBe(false);
  });
});
