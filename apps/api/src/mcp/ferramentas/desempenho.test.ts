import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DIRETORIA, FROTA, F_SINOP, GESTOR, porNome, rodar } from '../../__fixtures__/mcp';
import type { DiretoriaService } from '../../diretoria/diretoria.service';
import type { MetasService } from '../../metas/metas.service';
import type { NotaFrotaService } from '../../nota-frota/nota-frota.service';
import { podeUsar } from '../ferramenta';
import { ferramentasDesempenho } from './desempenho';

const componente = (codigo: string, rotulo: string, peso: number, pontos: number) => ({
  codigo,
  rotulo,
  valor: pontos / peso,
  peso,
  pontos,
  detalhe: '',
});

function montar() {
  const notas = {
    nota: vi.fn().mockResolvedValue({
      periodo: { de: '2026-10', ate: '2026-11' },
      pesos: {},
      geral: {
        nota: 82.5,
        faixa: 'atencao',
        motivo: 'Ponto mais fraco: checklists.',
        componentes: [
          componente('checklists_em_dia', 'Checklists em dia', 30, 20),
          componente('chamados_no_prazo', 'Chamados no prazo', 30, 25),
          componente('cadastros_completos', 'Cadastros completos', 20, 18.5),
          componente('chamados_com_responsavel', 'Chamados com responsável', 20, 19),
        ],
      },
      itens: [
        { chave: F_SINOP, rotulo: 'Sinop', nota: 90, faixa: 'boa', componentes: [], motivo: '' },
        { chave: 'x', rotulo: 'Sorriso', nota: 60, faixa: 'critica', componentes: [], motivo: '' },
      ],
    }),
  };
  const linha = (mes: string, combustivelPct: number | null) => ({
    filialId: F_SINOP,
    filial: 'Sinop',
    empresa: 'AM',
    cidade: 'Sinop',
    departamentoId: null,
    departamento: null,
    mes,
    combustivel: { metaL: 100, realizadoL: 120, gasto: 700.5, pct: combustivelPct, porTipo: {} },
    manutencao: { meta: 1000, realizado: 500.25, pct: 50 },
    custoKm: { meta: 1, realizado: 0.9, pct: 90, km: 1000, gasto: 900 },
    checklists: { metaPct: 90, emDiaPct: 80, emDia: 8, total: 10 },
  });
  const metas = {
    resultado: vi.fn().mockResolvedValue({
      linhas: [linha('2026-10', 120), linha('2026-11', null)],
      origem: {},
      simulado: true,
    }),
  };
  const filial = (posicao: number, nome: string, nota: number) => ({
    posicao,
    filialId: `7a000000-0000-4000-8000-00000000000${posicao}`,
    filial: nome,
    cidade: nome,
    empresaId: null,
    empresa: 'AM',
    nota,
    faixa: nota >= 85 ? 'boa' : 'critica',
    gasto: 1234.567,
    excessoMetaReais: 10.1,
  });
  const diretoria = {
    ranking: vi.fn().mockResolvedValue({
      itens: [
        filial(1, 'Sinop', 90),
        filial(2, 'Sorriso', 80),
        filial(3, 'Cuiabá', 70),
        filial(4, 'Lucas', 50),
      ],
      diferencaMelhorPior: 40,
    }),
  };
  const lista = ferramentasDesempenho({
    notas: notas as unknown as NotaFrotaService,
    metas: metas as unknown as MetasService,
    diretoria: diretoria as unknown as DiretoriaService,
  });
  return { lista, notas, metas, diretoria };
}

describe('ferramentas de desempenho', () => {
  it('nota_da_frota: métrica em pontos com os componentes; filtro vira recorte', async () => {
    const { lista, notas } = montar();
    const r = await rodar(
      porNome(lista, 'nota_da_frota'),
      { de: '2026-10', ate: '2026-11', filial_id: F_SINOP },
      GESTOR,
    );
    const filtros = notas.nota.mock.calls[0]![0];
    expect(filtros).toMatchObject({ filialId: F_SINOP, agrupar: 'filial' });
    expect(filtros.de).toEqual(new Date('2026-10-01T00:00:00Z'));
    expect(r.artefato).toMatchObject({
      kind: 'metric',
      value: 82.5,
      unit: 'pontos',
      subtitle: 'Faixa atenção',
      compare: [{ label: 'Checklists em dia (peso 30)', value: 20 }, {}, {}, {}],
    });
    expect(r.resumo).toContain('Melhor: Sinop (90,0). Pior: Sorriso (60,0).');
  });

  it('nota_da_frota: sem nota explica o motivo', async () => {
    const { lista, notas } = montar();
    notas.nota.mockResolvedValueOnce({
      periodo: { de: '2026-11', ate: '2026-11' },
      geral: { nota: null, faixa: 'sem_dados', motivo: 'Sem dados.', componentes: [] },
      itens: [],
    });
    const r = await rodar(porNome(lista, 'nota_da_frota'), {});
    expect(r.resumo).toMatch(/^Sem dados para a Nota da Frota/);
  });

  it('metas_status: tabela em % da meta e gasto em centavos', async () => {
    const { lista, metas } = montar();
    const r = await rodar(porNome(lista, 'metas_status'), { de: '2026-10', ate: '2026-11' });
    expect(metas.resultado).toHaveBeenCalled();
    expect(r.artefato).toMatchObject({
      kind: 'report',
      simulado: true,
      total: 2,
      rows: [
        {
          mes: '2026-10',
          departamento: 'Sem setor',
          combustivel_pct: 120,
          gasto: 120075,
        },
        { combustivel_pct: null },
      ],
    });
    expect(r.resumo).toContain('1 acima da meta de combustível e 0 acima da de manutenção');
    metas.resultado.mockResolvedValueOnce({ linhas: [], origem: {}, simulado: false });
    expect((await rodar(porNome(lista, 'metas_status'), {})).resumo).toMatch(/^Sem metas/);
  });

  it('ranking_filiais: só diretoria e gestão de frota; tabela com melhores e piores', async () => {
    const { lista, diretoria } = montar();
    const f = porNome(lista, 'ranking_filiais');
    expect(podeUsar(f, DIRETORIA)).toBe(true);
    expect(podeUsar(f, FROTA)).toBe(true);
    expect(podeUsar(f, GESTOR)).toBe(false);
    const r = await rodar(f, { de: '2026-10' }, DIRETORIA);
    expect(diretoria.ranking).toHaveBeenCalled();
    expect(r.artefato).toMatchObject({ total: 4 });
    expect((r.artefato as { rows: unknown[] }).rows[0]).toMatchObject({
      posicao: 1,
      filial: 'Sinop',
      gasto: 123457,
      excesso_meta: 1010,
      faixa: 'boa',
    });
    expect(r.resumo).toContain('Piores: 4º Lucas (50,0), 3º Cuiabá (70,0), 2º Sorriso (80,0).');
    expect(r.resumo).toContain('40,0 pontos');
  });

  it('ranking_filiais: o service continua barrando (403) e o vazio é explicado', async () => {
    const { lista, diretoria } = montar();
    const f = porNome(lista, 'ranking_filiais');
    diretoria.ranking.mockResolvedValueOnce({ itens: [], diferencaMelhorPior: null });
    expect((await rodar(f, {}, DIRETORIA)).resumo).toMatch(/^Sem nota/);
    diretoria.ranking.mockRejectedValueOnce(new ForbiddenException('não'));
    await expect(rodar(f, {}, DIRETORIA)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
