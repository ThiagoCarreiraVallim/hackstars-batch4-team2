import { describe, expect, it, vi } from 'vitest';
import { DIRETORIA, FROTA, F_SINOP, GESTOR, porNome, rodar, sessao } from '../../__fixtures__/mcp';
import type { ConciliacaoService } from '../../conciliacao/conciliacao.service';
import type { FechamentosService } from '../../fechamentos/fechamentos.service';
import type { PostosService } from '../../postos/postos.service';
import { podeUsar } from '../ferramenta';
import { ferramentasFinanceiro, podeVerFechamento } from './financeiro';

const linhaConciliacao = (
  placa: string,
  status: string,
  desvio: number | null,
  aprovado = false,
) => ({
  veiculoId: `c1000000-0000-4000-8000-00000000000${placa.length}`,
  placa,
  filialId: F_SINOP,
  filial: 'Sinop',
  departamentoId: null,
  departamento: null,
  kmAbastecido: 1000,
  kmRastreado: 1200,
  kmFaturado: null,
  kmInformado: null,
  ordensServico: 0,
  fontesRastreador: [],
  status,
  desvios: [],
  maiorDesvioPct: desvio,
  aprovacao: aprovado ? { justificativa: 'ok', aprovadoPor: 'x', aprovadoEm: new Date() } : null,
});

function montar() {
  const postos = {
    precosRede: vi.fn().mockResolvedValue([
      {
        cidade: 'Sinop',
        uf: 'MT',
        produto: 'diesel',
        postos: 3,
        menorPreco: 6.189,
        maiorPreco: 6.5,
        mediaPreco: 6.333,
        maisBarato: { id: 'p1', nome: 'Posto Trevo', preco: 6.189, origem: 'rpa' },
        manuais: 0,
        coletadoEm: '2026-11-19',
        atualizadoEm: new Date(),
      },
      {
        cidade: null,
        uf: null,
        produto: 'etanol',
        postos: 1,
        menorPreco: 4.5,
        maiorPreco: 4.5,
        mediaPreco: 4.5,
        maisBarato: { id: 'p2', nome: 'Posto Y', preco: 4.5, origem: 'manual' },
        manuais: 1,
        coletadoEm: '2026-11-18',
        atualizadoEm: new Date(),
      },
    ]),
  };
  const conciliacao = {
    listar: vi.fn().mockResolvedValue({
      mes: '2026-11',
      toleranciaPct: 10,
      resumo: {
        veiculosComDados: 3,
        veiculosComDesvio: 1,
        aprovados: 1,
        kmRastreado: 3600,
        kmFaturado: 0,
        kmSemOs: 0,
      },
      fontes: [],
      linhas: [
        linhaConciliacao('AAA1A11', 'divergente', 20),
        linhaConciliacao('BBB2B22', 'divergente', 15, true),
        linhaConciliacao('CCC3C33', 'ok', 2),
      ],
    }),
  };
  const filial = (nome: string, situacao: string, pendencias: number) => ({
    filialId: F_SINOP,
    filial: nome,
    nome: `AM ${nome}`,
    empresa: 'AM',
    situacao,
    totalPrime: 1000.105,
    totalFaturas: 500,
    totalNotas: 0,
    total: 1500.105,
    abastecimentos: 10,
    pendencias: Array.from({ length: pendencias }, () => ({
      tipo: 'falta_fatura',
      descricao: 'x',
    })),
    sha256: null,
    hashConfere: null,
    assinadoPor: 'sub-segredo',
    assinadoEm: null,
    reaberto: false,
  });
  const fechamentos = {
    listar: vi.fn().mockResolvedValue({
      mes: '2026-10',
      resumo: {
        filiais: 2,
        porSituacao: { coletando: 0, em_revisao: 1, pronto: 1, assinado: 0, enviado: 0 },
        pendencias: 2,
        total: 3000.21,
      },
      filiais: [filial('Sinop', 'em_revisao', 2), filial('Sorriso', 'pronto', 0)],
    }),
  };
  const lista = ferramentasFinanceiro({
    postos: postos as unknown as PostosService,
    conciliacao: conciliacao as unknown as ConciliacaoService,
    fechamentos: fechamentos as unknown as FechamentosService,
  });
  return { lista, postos, conciliacao, fechamentos };
}

describe('ferramentas financeiras', () => {
  it('precos_rede: centavos por litro inteiros e o posto mais barato', async () => {
    const { lista, postos } = montar();
    const r = await rodar(porNome(lista, 'precos_rede'), { cidade: 'sinop', produto: 'diesel' });
    expect(postos.precosRede).toHaveBeenCalledWith({ cidade: 'sinop', produto: 'diesel' });
    expect(r.artefato).toMatchObject({
      total: 2,
      rows: [
        { cidade: 'Sinop/MT', menor: 619, media: 633, maior: 650, mais_barato: 'Posto Trevo' },
        { cidade: 'Sem cidade' },
      ],
    });
    expect(r.resumo).toContain('Sinop/MT diesel: menor R$ 6,19 (Posto Trevo), média R$ 6,33');
    postos.precosRede.mockResolvedValueOnce([]);
    expect((await rodar(porNome(lista, 'precos_rede'), {})).resumo).toMatch(/^Sem preços/);
  });

  it('conciliacao_km: por padrão só divergentes sem aprovação; resumo do mês', async () => {
    const { lista, conciliacao } = montar();
    const f = porNome(lista, 'conciliacao_km');
    const r = await rodar(f, { mes: '2026-11', filial_id: F_SINOP }, GESTOR);
    expect(conciliacao.listar.mock.calls[0]![0]).toMatchObject({
      mes: '2026-11',
      filialId: F_SINOP,
      toleranciaPct: 10,
    });
    expect(r.artefato).toMatchObject({
      total: 1,
      rows: [{ placa: 'AAA1A11', maior_desvio_pct: 20, aprovado: false, status: 'divergente' }],
      totals: { km_rastreado: 3600 },
    });
    expect(r.resumo).toContain('Maiores desvios: AAA1A11 20,0 %');
    const todos = await rodar(f, { somente_divergentes: false, tolerancia_pct: 5 }, GESTOR);
    expect(conciliacao.listar.mock.calls[1]![0]).toMatchObject({ toleranciaPct: 5 });
    expect(todos.artefato).toMatchObject({ total: 3 });
  });

  it('fechamento_mes: quem gera ou aprova; totais em centavos, sem quem assinou', async () => {
    const { lista, fechamentos } = montar();
    const f = porNome(lista, 'fechamento_mes');
    expect(podeUsar(f, FROTA)).toBe(true);
    expect(podeUsar(f, DIRETORIA)).toBe(true);
    expect(podeUsar(f, sessao('financeiro'))).toBe(false);
    expect(podeUsar(f, GESTOR)).toBe(false);
    expect(podeVerFechamento(sessao('admin_ti'))).toBe(false);
    const r = await rodar(f, { mes: '2026-10' });
    expect(fechamentos.listar.mock.calls[0]![0]).toEqual({ mes: '2026-10' });
    expect(r.artefato).toMatchObject({
      subtitle: '1 em revisão · 1 pronto',
      rows: [{ filial: 'AM Sinop', total_prime: 100011, total: 150011, pendencias: 2 }, {}],
      totals: { total: 300022, pendencias: 2 },
    });
    expect(JSON.stringify(r.artefato)).not.toContain('sub-segredo');
    expect(r.resumo).toContain('Com pendência: AM Sinop (2).');
  });
});
