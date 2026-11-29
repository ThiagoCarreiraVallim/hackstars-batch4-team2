// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
// Cada ferramenta roda sobre os services de verdade, com o token delegado de verdade, e o
// artefato tem de passar no schema de @frota/domain. O gestor de filial não pode receber
// nada de fora da área dele em nenhuma ferramenta (#99).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { filiais, veiculos } from '@frota/db';
import { artefatoSchema } from '@frota/domain';
import { Test, type TestingModule } from '@nestjs/testing';
import { ne } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { configTeste } from '../__fixtures__/config';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { ArquivosTemporariosService } from '../armazenamento/arquivos-temporarios';
import { AssinadorDelegado } from '../auth/token-delegado';
import { TokenDelegadoService } from '../auth/token-delegado.service';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import { UsuariosRepositorioDrizzle } from '../auth/usuarios.repositorio';
import { AuditoriaService } from '../core/auditoria.service';
import { CoreModule } from '../core/core.module';
import { McpModule } from './mcp.module';
import { McpService, type ResultadoChamada } from './mcp.service';

/** Argumentos de cada ferramenta (snake_case, como o agente manda). */
const ARGUMENTOS: Record<string, Record<string, unknown>> = {
  gastos_por_periodo: { de: '2026-01', ate: '2026-11', agrupar: 'filial' },
  bloqueios_por_periodo: { de: '2026-01', ate: '2026-11', agrupar: 'veiculo' },
  economia_combustivel: { de: '2026-01', ate: '2026-11' },
  nota_da_frota: { de: '2026-09', ate: '2026-11' },
  metas_status: { de: '2026-10', ate: '2026-11' },
  ranking_filiais: { de: '2026-10', ate: '2026-11' },
  checklists_semana: {},
  chamados_resumo: { incluir_resolvidos: true },
  buscar_veiculo: {},
  precos_rede: {},
  conciliacao_km: { mes: '2026-11', somente_divergentes: false },
  fechamento_mes: { mes: '2026-10' },
  opcoes_filtro: {},
  gerar_relatorio: { tipo: 'gastos', formato: 'xlsx', filtros: { de: '2026-01', ate: '2026-11' } },
  gerar_grafico: {
    ferramenta: 'gastos_por_periodo',
    argumentos: { de: '2026-01', ate: '2026-11', agrupar: 'filial' },
  },
};

/** Textos das células de todas as abas de um XLSX. */
async function textosXlsx(conteudo: Buffer): Promise<string> {
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(conteudo as unknown as ArrayBuffer);
  const textos: string[] = [];
  for (const aba of livro.worksheets) {
    aba.eachRow((l) => l.eachCell((c) => void textos.push(String(c.value))));
  }
  return textos.join('\n');
}

describeComBanco('McpService (Postgres real)', () => {
  const conexao = conectarTeste();
  // relatórios do #102 vão para uma pasta temporária (driver local), apagada no fim
  const pasta = mkdtempSync(join(tmpdir(), 'frota-mcp-'));
  const config = configTeste({ NODE_ENV: 'test', STORAGE_DIR: pasta });
  let modulo: TestingModule;
  let mcp: McpService;
  let frota: Autenticado;
  let gestor: Autenticado;
  let filialGestor: { id: string; nome: string };
  let placaDentro: string;
  let foraIds: string[];
  let foraPlacas: string[];
  let foraNomes: string[];

  async function sessao(papel: string, filialId: string | null): Promise<Autenticado> {
    const repo = new UsuariosRepositorioDrizzle(conexao.db);
    const u = await repo.salvarDoLogto({
      logtoId: `teste-mcp-${papel}-${sufixo()}`,
      nome: `Teste ${papel}`,
      papel: papel as Autenticado['papel'],
      papeisLogto: [papel],
      filialId,
    });
    const emissor = new TokenDelegadoService(repo, modulo.get(AuditoriaService), config);
    const { token } = await emissor.emitir(u.id, SERVICO);
    return new AssinadorDelegado(config.API_SERVICE_TOKEN).verificar(token);
  }

  beforeAll(async () => {
    modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config, conexao }), ArmazenamentoModule, McpModule],
    }).compile();
    mcp = modulo.get(McpService);

    const todas = await conexao.db.select({ id: filiais.id, nome: filiais.nome }).from(filiais);
    const frotaPorFilial = await conexao.db
      .select({ id: veiculos.id, placa: veiculos.placa, filialId: veiculos.filialId })
      .from(veiculos);
    const contagem = (id: string) => frotaPorFilial.filter((v) => v.filialId === id).length;
    filialGestor = [...todas].sort((a, b) => contagem(b.id) - contagem(a.id))[0]!;
    placaDentro = frotaPorFilial.find((v) => v.filialId === filialGestor.id)!.placa;
    const fora = await conexao.db
      .select({ id: veiculos.id, placa: veiculos.placa })
      .from(veiculos)
      .where(ne(veiculos.filialId, filialGestor.id));
    foraPlacas = fora.map((v) => v.placa);
    foraIds = [
      ...fora.map((v) => v.id),
      ...todas.filter((f) => f.id !== filialGestor.id).map((f) => f.id),
    ];
    foraNomes = todas
      .filter((f) => f.id !== filialGestor.id && !filialGestor.nome.includes(f.nome))
      .map((f) => f.nome);

    frota = await sessao('gestao_frota', null);
    gestor = await sessao('gestor_filial', filialGestor.id);
  });
  afterAll(async () => {
    await modulo.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  const chamar = async (nome: string, args: Record<string, unknown>, u: Autenticado) => {
    const r = await mcp.chamar(nome, args, u);
    expect(r, `${nome} existe para ${u.papel}`).not.toBeNull();
    return r as ResultadoChamada;
  };

  const valido = (nome: string, r: ResultadoChamada) => {
    expect(r.isError, `${nome}: ${r.content[0]?.text}`).toBeUndefined();
    expect(r.content[0]!.text.length).toBeLessThanOrEqual(600);
    const a = artefatoSchema.safeParse(r.structuredContent);
    expect(a.success, `${nome}: ${a.error?.message}`).toBe(true);
    return a.data!;
  };

  it('tools/list: gestão de frota vê as 17; gestor de filial não vê ranking nem fechamento', () => {
    expect(mcp.listar(frota).tools).toHaveLength(17);
    const doGestor = mcp.listar(gestor).tools.map((t) => t.name);
    expect(doGestor).not.toContain('ranking_filiais');
    expect(doGestor).not.toContain('fechamento_mes');
    expect(doGestor).toContain('gastos_por_periodo');
  });

  it('cada ferramenta devolve um artefato válido para a gestão de frota', async () => {
    const args = {
      ...ARGUMENTOS,
      ficha_veiculo: { placa: placaDentro },
      abastecimentos_veiculo: { placa: placaDentro, desde: '2026-01-01' },
    };
    for (const t of mcp.listar(frota).tools) {
      const r = await chamar(t.name, args[t.name as keyof typeof args] ?? {}, frota);
      const a = valido(t.name, r);
      expect(a.kind, t.name).toBe(t._meta['frota/artefato']);
    }
  });

  it('vazamento: o gestor de filial não recebe nada de fora da filial em nenhuma ferramenta', async () => {
    const args = {
      ...ARGUMENTOS,
      ficha_veiculo: { placa: placaDentro },
      abastecimentos_veiculo: { placa: placaDentro, desde: '2026-01-01' },
    };
    for (const t of mcp.listar(gestor).tools) {
      const r = await chamar(t.name, args[t.name as keyof typeof args] ?? {}, gestor);
      valido(t.name, r);
      // preços da rede são públicos para quem tem painel:ler (não são dado de filial)
      if (t.name === 'precos_rede') continue;
      const tudo = JSON.stringify(r);
      for (const id of foraIds) expect(tudo, `${t.name} vazou ${id}`).not.toContain(id);
      for (const p of foraPlacas) expect(tudo, `${t.name} vazou ${p}`).not.toContain(p);
      for (const n of foraNomes) expect(tudo, `${t.name} vazou ${n}`).not.toContain(n);
    }
  });

  it('vazamento: veículo de outra filial = NOT_FOUND; filtro de outra filial = vazio', async () => {
    const outra = foraPlacas[0]!;
    for (const nome of ['ficha_veiculo', 'abastecimentos_veiculo']) {
      const r = await chamar(nome, { placa: outra }, gestor);
      expect(r.isError, nome).toBe(true);
      expect(r.content[0]!.text).toMatch(/^\[NOT_FOUND\]/);
    }
    const filialFora = foraIds.at(-1)!;
    const gastos = await chamar(
      'gastos_por_periodo',
      { de: '2026-01', ate: '2026-11', filial_id: filialFora },
      gestor,
    );
    expect(valido('gastos_por_periodo', gastos)).toMatchObject({ bars: [] });
    const busca = await chamar('buscar_veiculo', { filial_id: filialFora }, gestor);
    expect(valido('buscar_veiculo', busca)).toMatchObject({ items: [], total: 0 });
  });

  it('relatórios (#102): o arquivo do gestor de filial não traz linha de outra filial', async () => {
    const arquivos = modulo.get(ArquivosTemporariosService);
    const pedidos = [
      { tipo: 'veiculos', formato: 'xlsx' },
      { tipo: 'abastecimentos', formato: 'xlsx', filtros: { de: '2026-01', ate: '2026-11' } },
      {
        tipo: 'gastos',
        formato: 'xlsx',
        filtros: { de: '2026-01', ate: '2026-11', agrupar: 'filial' },
      },
      {
        tipo: 'bloqueios',
        formato: 'xlsx',
        filtros: { de: '2026-01', ate: '2026-11', agrupar: 'veiculo' },
      },
    ];
    for (const args of pedidos) {
      const r = await chamar('gerar_relatorio', args, gestor);
      const a = valido(`gerar_relatorio ${args.tipo}`, r);
      expect(a.kind).toBe('file');
      const chave = new URL((a as { url: string }).url).searchParams.get('chave')!;
      expect(chave.startsWith(`relatorios/${gestor.usuarioId}/`)).toBe(true);
      const texto = await textosXlsx((await arquivos.ler(chave))!);
      for (const p of foraPlacas) expect(texto, `${args.tipo} vazou ${p}`).not.toContain(p);
      for (const n of foraNomes) expect(texto, `${args.tipo} vazou ${n}`).not.toContain(n);
    }
    const veiculosDoGestor = await textosXlsx(
      (await arquivos.ler(
        new URL(
          (
            (await chamar('gerar_relatorio', { tipo: 'veiculos' }, gestor)).structuredContent as {
              url: string;
            }
          ).url,
        ).searchParams.get('chave')!,
      ))!,
    );
    expect(veiculosDoGestor).toContain(placaDentro);
    const [auditado] = await conexao.sql<{ dados: Record<string, unknown> }[]>`
      select dados from audit_log where acao = 'relatorio.gerado' order by id desc limit 1`;
    expect(auditado!.dados).toMatchObject({ tipo: 'veiculos', formato: 'xlsx', delegado: true });
  });

  it('gastos do gestor = gastos da gestão de frota filtrados pela filial dele', async () => {
    const periodo = { de: '2026-01', ate: '2026-11', agrupar: 'mes' };
    const total = (r: ResultadoChamada) =>
      (r.structuredContent as { bars: { value: number }[] }).bars.reduce((s, b) => s + b.value, 0);
    const doGestor = await chamar('gastos_por_periodo', periodo, gestor);
    const daFrota = await chamar(
      'gastos_por_periodo',
      { ...periodo, filial_id: filialGestor.id },
      frota,
    );
    expect(total(doGestor)).toBe(total(daFrota));
  });

  it('audita cada chamada sem o resultado', async () => {
    const auditoria = modulo.get(AuditoriaService);
    expect(auditoria).toBeDefined();
    const antes = await conexao.sql<{ n: number }[]>`
      select count(*)::int as n from audit_log where acao = 'agente.ferramenta'`;
    await chamar('opcoes_filtro', { busca: 'sinop' }, gestor);
    const [linha] = await conexao.sql<{ dados: Record<string, unknown>; ator_id: string }[]>`
      select dados, ator_id from audit_log where acao = 'agente.ferramenta'
      order by id desc limit 1`;
    const depois = await conexao.sql<{ n: number }[]>`
      select count(*)::int as n from audit_log where acao = 'agente.ferramenta'`;
    expect(depois[0]!.n).toBe(antes[0]!.n + 1);
    expect(linha!.ator_id).toBe(gestor.logtoId);
    expect(linha!.dados).toMatchObject({
      ferramenta: 'opcoes_filtro',
      argumentos: { busca: 'sinop' },
      ok: true,
      delegado: true,
    });
    expect(Object.keys(linha!.dados)).not.toContain('resultado');
  });
});
