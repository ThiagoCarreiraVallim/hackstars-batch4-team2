import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import { EconomiaRepositorioFalso } from './__fixtures__/economia';
import { EconomiaService, podeVerEconomia } from './economia.service';
import { filtrosEconomiaSchema } from './economia.schema';

const escopo = vi.hoisted(() => ({ atual: {} as Record<string, string[]> }));
vi.mock('../auth/escopo', () => ({ escopoDaSessao: () => escopo.atual }));

const pessoa = (escopos: string[]): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-teste',
  escopos,
});
const GESTOR = pessoa(['painel:ler']);
const AGORA = new Date('2031-05-20T12:00:00Z');
const f = (x: Record<string, unknown> = {}) =>
  filtrosEconomiaSchema.parse({ de: '2031-04', ate: '2031-05', ...x });

describe('EconomiaService', () => {
  let repo: EconomiaRepositorioFalso;
  let servico: EconomiaService;

  beforeEach(() => {
    escopo.atual = {};
    repo = new EconomiaRepositorioFalso();
    servico = new EconomiaService(repo);
  });

  it('calcula KPIs, série e tabela do último mês fechado', async () => {
    const r = await servico.economia(f(), GESTOR, AGORA);
    expect(r.de).toBe('2031-04');
    expect(r.mesCidade).toBe('2031-04');
    expect(r.kpis).toEqual({
      gasto: 975,
      economiaConservadora: 120,
      economiaMaxima: 130,
      percentualConservadora: 12.3,
      percentualMaxima: 13.3,
    });
    expect(r.cobertura).toEqual({ abastecimentosComReferencia: 2, total: 3 });
    expect(r.porMes.map((m) => m.mes)).toEqual(['2031-04', '2031-05']);
    expect(r.porCidade).toEqual([
      expect.objectContaining({ cidade: 'Cidade Alfa', menorPrecoHoje: 5.2, economiaMes: 130 }),
    ]);
  });

  it('período em Cuiabá, filtros (com sinônimos) e escopo da sessão vão ao repositório', async () => {
    escopo.atual = { filialIds: ['f-gestor'] };
    const filial = '00000000-0000-4000-8000-000000000001';
    const dep = '00000000-0000-4000-8000-000000000002';
    await servico.economia(f({ unidade: filial, setor: dep }), GESTOR, AGORA);
    expect(repo.chamadas[0]).toEqual({
      recorte: {
        inicio: new Date('2031-04-01T04:00:00Z'),
        fim: new Date('2031-06-01T04:00:00Z'),
        empresaIds: undefined,
        filialIds: [filial],
        departamentoIds: [dep],
      },
      escopo: { filialIds: ['f-gestor'] },
    });
    await servico.economia(f({ filialId: dep, departamento: filial }), GESTOR, AGORA);
    expect(repo.chamadas[1]!.recorte).toMatchObject({
      filialIds: [dep],
      departamentoIds: [filial],
    });
  });

  it('sem painel:ler = 403; token de serviço pode', async () => {
    await expect(servico.economia(f(), pessoa([]), AGORA)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(podeVerEconomia(SERVICO)).toBe(true);
    expect(podeVerEconomia(GESTOR)).toBe(true);
    expect(podeVerEconomia(pessoa(['veiculos:ler']))).toBe(false);
  });
});
