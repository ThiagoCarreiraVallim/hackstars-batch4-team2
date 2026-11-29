// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
// O dashboard da gestão de frota, compartilhado com os gestores de filial, roda as ferramentas
// de verdade do /mcp com a sessão de quem vê: o gestor só recebe a própria filial (#107).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { filiais, usuarios, veiculos } from '@frota/db';
import { Test, type TestingModule } from '@nestjs/testing';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { conectarTeste, describeComBanco, sufixo } from '../__fixtures__/banco';
import { configTeste } from '../__fixtures__/config';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { AssinadorDelegado } from '../auth/token-delegado';
import { TokenDelegadoService } from '../auth/token-delegado.service';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import { UsuariosRepositorioDrizzle } from '../auth/usuarios.repositorio';
import { AuditoriaService } from '../core/auditoria.service';
import { CoreModule } from '../core/core.module';
import { DashboardsModule } from './dashboards.module';
import { DashboardsService } from './dashboards.service';

describeComBanco('DashboardsService (Postgres real)', () => {
  const conexao = conectarTeste();
  const pasta = mkdtempSync(join(tmpdir(), 'frota-dashboards-'));
  const config = configTeste({ NODE_ENV: 'test', STORAGE_DIR: pasta });
  const criados: string[] = [];
  let modulo: TestingModule;
  let service: DashboardsService;

  async function sessao(papel: string, filialId: string | null): Promise<Autenticado> {
    const repo = new UsuariosRepositorioDrizzle(conexao.db);
    const u = await repo.salvarDoLogto({
      logtoId: `teste-dashboard-${papel}-${sufixo()}`,
      nome: `Teste ${papel}`,
      papel: papel as Autenticado['papel'],
      papeisLogto: [papel],
      filialId,
    });
    criados.push(u.id);
    const emissor = new TokenDelegadoService(repo, modulo.get(AuditoriaService), config);
    const { token } = await emissor.emitir(u.id, SERVICO);
    return new AssinadorDelegado(config.API_SERVICE_TOKEN).verificar(token);
  }

  beforeAll(async () => {
    modulo = await Test.createTestingModule({
      imports: [CoreModule.forRoot({ config, conexao }), ArmazenamentoModule, DashboardsModule],
    }).compile();
    service = modulo.get(DashboardsService);
  });
  afterAll(async () => {
    if (criados.length) await conexao.db.delete(usuarios).where(inArray(usuarios.id, criados));
    await modulo.close();
    await conexao.sql.end();
    rmSync(pasta, { recursive: true, force: true });
  });

  it('compartilhado: cada um vê o próprio escopo; o que não é do perfil volta sem dado', async () => {
    const todas = await conexao.db.select({ id: filiais.id, nome: filiais.nome }).from(filiais);
    const frotaPorFilial = await conexao.db.select({ filialId: veiculos.filialId }).from(veiculos);
    const contagem = (id: string) => frotaPorFilial.filter((v) => v.filialId === id).length;
    const minha = [...todas].sort((a, b) => contagem(b.id) - contagem(a.id))[0]!;
    const outras = todas.filter((f) => f.id !== minha.id);

    const frota = await sessao('gestao_frota', null);
    const gestor = await sessao('gestor_filial', minha.id);
    const d = await service.criar(
      {
        nome: `Rede ${sufixo()}`,
        compartilhadoCom: ['gestor_filial'],
        widgets: [
          {
            ferramenta: 'gastos_por_periodo',
            argumentos: { de: '2026-01', ate: '2026-11', agrupar: 'filial' },
          },
          { ferramenta: 'ranking_filiais', argumentos: { de: '2026-10', ate: '2026-11' } },
        ],
      },
      frota,
    );
    const [gastos, ranking] = d.widgets;

    const daFrota = await service.dados(d.id, {}, frota);
    expect(daFrota.widgets.every((w) => w.ok)).toBe(true);

    const doGestor = await service.dados(d.id, {}, gestor);
    const g = doGestor.widgets.find((w) => w.id === gastos!.id)!;
    expect(g.ok).toBe(true);
    if (g.ok && g.artefato.kind === 'bars') {
      for (const barra of g.artefato.bars) expect(barra.id ?? minha.id).toBe(minha.id);
    }
    expect(doGestor.widgets.find((w) => w.id === ranking!.id)).toMatchObject({
      ok: false,
      erro: { categoria: 'UNAUTHORIZED' },
    });
    // a frota vê várias filiais na mesma consulta; o gestor, só a dele
    const f = daFrota.widgets.find((w) => w.id === gastos!.id)!;
    const rotulos = (w: typeof g) => (w.ok && w.artefato.kind === 'bars' ? w.artefato.bars : []);
    expect(rotulos(f).length).toBeGreaterThan(1);
    expect(rotulos(g).length).toBeGreaterThan(0);
    expect(rotulos(g).length).toBeLessThan(rotulos(f).length);
    const json = JSON.stringify(doGestor);
    for (const o of outras) {
      expect(json).not.toContain(o.id);
      if (!minha.nome.includes(o.nome)) expect(json).not.toContain(`"${o.nome}"`);
    }

    // o gestor não edita o dashboard da frota; a frota apaga e os widgets vão junto
    await expect(service.apagar(d.id, gestor)).rejects.toThrow('Só quem criou');
    await service.apagar(d.id, frota);
    const [sobrou] = await conexao.db
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(eq(usuarios.id, frota.usuarioId!));
    expect(sobrou).toBeTruthy();
  });
});
