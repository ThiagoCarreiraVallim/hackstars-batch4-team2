import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEP_COMERCIAL,
  DEP_SERVICOS,
  FILIAL_ALFA,
  FILIAL_BETA,
  FonteGastosFalsa,
} from '../__fixtures__/gastos-c3';
import { MetasRepositorioFalso } from '../__fixtures__/metas';
import type { AbastecimentosService } from '../abastecimentos/abastecimentos.service';
import { DESENVOLVIMENTO } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import { definirMetaSchema, filtrosResultadoSchema } from './metas.schema';
import { MetasService } from './metas.service';
import { resolverRecorte } from './recorte';

const AGORA = new Date('2026-12-05T12:00:00Z');

function criar() {
  const repo = new MetasRepositorioFalso();
  const registrar = vi.fn().mockResolvedValue(undefined);
  const consumo = vi.fn().mockResolvedValue([
    { veiculoId: 'v-alfa-1', kmRodado: 5000 },
    { veiculoId: 'v-beta-1', kmRodado: 3000 },
    { veiculoId: 'fora-do-recorte', kmRodado: 999 },
  ]);
  const servico = new MetasService(
    repo,
    new FonteGastosFalsa(),
    { consumo } as unknown as AbastecimentosService,
    { registrar } as unknown as AuditoriaService,
  );
  return { repo, registrar, consumo, servico };
}

describe('MetasService.resultado', () => {
  let t: ReturnType<typeof criar>;
  beforeEach(() => {
    t = criar();
  });

  it('linhas filial × departamento × mês em % da meta (100 % = meta)', async () => {
    const r = await t.servico.resultado(
      filtrosResultadoSchema.parse({ de: '2026-11', ate: '2026-11' }),
      DESENVOLVIMENTO,
      AGORA,
    );
    expect(r.origem).toEqual({ combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' });
    expect(r.simulado).toBe(true);
    expect(r.linhas.map((l) => [l.filial, l.departamento])).toEqual([
      ['Alfa', 'Comercial'],
      ['Alfa', 'Serviços'],
      ['Beta', 'Serviços'],
    ]);
    const [comercial, servicos, beta] = r.linhas;
    // Serviços tem meta própria (900 L, R$ 4.000, R$ 1,10/km)
    expect(servicos).toMatchObject({
      filialId: FILIAL_ALFA,
      departamentoId: DEP_SERVICOS,
      empresa: 'Empresa A',
      mes: '2026-11',
      combustivel: { metaL: 900, realizadoL: 990, gasto: 5500, pct: 110 },
      manutencao: { meta: 4000, realizado: 3000, pct: 75 },
      custoKm: { meta: 1.1, realizado: 1.7, pct: 155, km: 5000, gasto: 8500 },
      checklists: { metaPct: 90, emDiaPct: 100, emDia: 4, total: 4 },
    });
    // Comercial herda o padrão do grupo (300 L); sem km, custo por km fica sem dado
    expect(comercial).toMatchObject({
      departamentoId: DEP_COMERCIAL,
      combustivel: {
        metaL: 300,
        realizadoL: 300,
        pct: 100,
        porTipo: { gasolina: 200, etanol: 100 },
      },
      manutencao: { meta: 1500, realizado: 0, pct: 0 },
      custoKm: { realizado: null, pct: null, km: 0 },
    });
    expect(beta).toMatchObject({
      filialId: FILIAL_BETA,
      combustivel: { pct: 50 },
      manutencao: { pct: 25 },
      custoKm: { realizado: 1.23, pct: 112 },
      checklists: { emDiaPct: 25, emDia: 1, total: 4 },
    });
    expect(t.consumo).toHaveBeenCalledWith(
      expect.objectContaining({
        desde: new Date('2026-11-01T00:00:00Z'),
        ate: new Date('2026-11-30T00:00:00Z'),
      }),
    );
  });

  it('filial e departamento filtram; recorte fora do escopo devolve vazio', async () => {
    const r = await t.servico.resultado(
      filtrosResultadoSchema.parse({ filialId: FILIAL_BETA, de: '2026-11', ate: '2026-11' }),
      DESENVOLVIMENTO,
      AGORA,
    );
    expect(r.linhas.map((l) => l.filial)).toEqual(['Beta']);
    const vazio = await t.servico.resultadoDoRecorte(
      { ...resolverRecorte({}, {}, AGORA), vazio: true },
      AGORA,
    );
    expect(vazio.linhas).toEqual([]);
  });
});

describe('MetasService.definir e listar', () => {
  it('upsert com auditoria meta.definida (antes e depois)', async () => {
    const t = criar();
    const dados = definirMetaSchema.parse({
      filialId: null,
      departamentoId: null,
      competenciaInicio: '2026-01',
      combustivelLitrosMes: 320,
      manutencaoReaisMes: 1600,
      custoKmReais: 1.25,
      checklistEmDiaPct: 90,
    });
    const meta = await t.servico.definir(dados, DESENVOLVIMENTO, AGORA);
    expect(meta).toMatchObject({ id: 'm-padrao', combustivelLitrosMes: 320, padrao: true });
    expect(t.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'meta.definida',
        entidade: 'meta',
        entidadeId: 'm-padrao',
        atorId: 'dev',
        dados: expect.objectContaining({
          antes: expect.objectContaining({ combustivelLitrosMes: 300 }),
          depois: expect.objectContaining({ combustivelLitrosMes: 320 }),
        }),
      }),
    );
    expect(await t.servico.listar({}, DESENVOLVIMENTO)).toHaveLength(2);
  });

  it('valida a entrada com mensagens em pt-BR', () => {
    const r = definirMetaSchema.safeParse({
      filialId: null,
      departamentoId: null,
      competenciaInicio: '2026-13',
      combustivelLitrosMes: 0,
      manutencaoReaisMes: -1,
      custoKmReais: 101,
      checklistEmDiaPct: 120,
    });
    expect(r.success).toBe(false);
    const msgs = r.error!.issues.map((i) => i.message);
    expect(msgs).toContain('Informe um número maior que zero.');
    expect(msgs).toContain('Informe de 0 a 100.');
  });
});
