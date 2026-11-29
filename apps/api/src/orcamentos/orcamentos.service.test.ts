import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import type { OrcamentosRepositorio } from './orcamentos.repositorio';
import { resumoOrcamentoSchema, type LinhaOrcamentoResposta } from './orcamentos.schema';
import { OrcamentosService } from './orcamentos.service';

const AGORA = new Date('2026-11-28T12:00:00Z');
const linha = (
  area: string,
  competencia: string,
  previsto: number,
  realizado: number | null,
): LinhaOrcamentoResposta => ({
  id: `${area}-${competencia}`,
  empresaId: null,
  filialId: 'f1',
  filial: 'Lucas do Rio Verde',
  centroCustoId: 'cc',
  area,
  categoria: 'combustivel_diesel',
  origem: 'cartao_prime',
  competencia,
  previsto,
  realizado,
  importacaoId: null,
  simulado: true,
});

function criar() {
  const repo = {
    listar: vi
      .fn()
      .mockResolvedValue([
        linha('Serviços', '2026-10', 1000, 1300),
        linha('Serviços', '2026-11', 1000, null),
        linha('Peças', '2026-10', 500, 400),
      ]),
    porId: vi.fn(async (id: string) => (id === 'x' ? linha('Peças', '2026-10', 500, 400) : null)),
    salvar: vi.fn(async () => linha('Peças', '2026-12', 1, null)),
    atualizar: vi.fn(async () => linha('Peças', '2026-10', 500, 450)),
  };
  const registrar = vi.fn().mockResolvedValue(undefined);
  const servico = new OrcamentosService(
    repo as unknown as OrcamentosRepositorio,
    { registrar } as unknown as AuditoriaService,
  );
  return { repo, registrar, servico };
}

describe('OrcamentosService', () => {
  it('resumo por área com desvio e % da meta; ano padrão do mês atual', async () => {
    const { servico, repo } = criar();
    const r = await servico.resumo(resumoOrcamentoSchema.parse({}), AGORA);
    expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ ano: 2026 }));
    expect(r.total).toMatchObject({
      previsto: 2500,
      realizado: 1700,
      desvio: 200,
      dentroDaMeta: false,
    });
    expect(r.grupos.map((g) => [g.chave, g.desvio])).toEqual([
      ['Serviços', 300],
      ['Peças', -100],
    ]);
    expect(r.desvios.map((d) => d.chave)).toEqual(['Serviços']);
    const porMes = await servico.resumo(
      resumoOrcamentoSchema.parse({ agrupar: 'area_categoria', ano: '2026' }),
      AGORA,
    );
    expect(porMes.grupos[0]).toMatchObject({ area: 'Serviços', categoria: 'combustivel_diesel' });
  });

  it('cruza o filtro com a área da sessão (C4)', async () => {
    const { servico, repo } = criar();
    await servico.listar({ filialId: 'f2' }, AGORA, { filialIds: ['f1'] });
    expect(repo.listar).toHaveBeenLastCalledWith(
      expect.objectContaining({ restricao: expect.objectContaining({ vazio: true }) }),
    );
    await servico.resumo(resumoOrcamentoSchema.parse({}), AGORA, { filialIds: ['f1'] });
    expect(repo.listar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        restricao: expect.objectContaining({ filialIds: ['f1'], vazio: false }),
      }),
    );
  });

  it('salva e atualiza com auditoria; 404', async () => {
    const { servico, registrar, repo } = criar();
    await servico.salvar(
      {
        filialId: 'f1',
        centroCustoId: 'cc',
        categoria: 'arla',
        origem: 'cartao_prime',
        competencia: new Date('2026-12-01'),
        previsto: 1,
      },
      's',
    );
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'orcamento.salvo' }));
    await servico.atualizar('x', { realizado: 450 }, 's');
    expect(registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({ dados: { mudancas: { realizado: { antes: 400, depois: 450 } } } }),
    );
    await expect(servico.atualizar('y', { realizado: 1 }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    repo.atualizar.mockResolvedValueOnce(null as never);
    await expect(servico.atualizar('x', { realizado: 1 }, 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
