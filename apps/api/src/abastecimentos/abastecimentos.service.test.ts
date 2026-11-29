import { describe, expect, it, vi } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import type { AbastecimentosRepositorio, LinhaConsumo } from './abastecimentos.repositorio';
import { AbastecimentosService } from './abastecimentos.service';

const V1 = 'c1000000-0000-4000-8000-000000000001';
const V2 = 'c1000000-0000-4000-8000-000000000002';
const F1 = '7a000000-0000-4000-8000-000000000001';

const linha = (
  veiculoId: string,
  dia: number,
  km: number,
  litros: number,
  extra: Partial<LinhaConsumo> = {},
): LinhaConsumo => ({
  veiculoId,
  placa: veiculoId === V1 ? 'AAA1A11' : 'BBB2B22',
  filialId: F1,
  combustivelVeiculo: veiculoId === V1 ? 'diesel' : 'flex',
  ocorridoEm: new Date(Date.UTC(2026, 10, dia, 12)),
  litros,
  valor: litros * 6,
  km,
  status: 'aprovado',
  combustivel: veiculoId === V1 ? 'diesel' : 'etanol',
  ...extra,
});

describe('AbastecimentosService', () => {
  const repo = {
    listar: vi.fn().mockResolvedValue([]),
    paraConsumo: vi
      .fn()
      .mockResolvedValue([
        linha(V1, 1, 1_000, 50),
        linha(V1, 5, 1_400, 100),
        linha(V2, 1, 500, 40),
        linha(V2, 3, 600, 30, { status: 'recusado' }),
        linha(V2, 4, 900, 40),
      ]),
    regrasAtivas: vi.fn().mockResolvedValue([
      {
        escopo: 'geral',
        filialId: null,
        veiculoId: null,
        ativo: true,
        versao: 1,
        faixasKmL: { diesel: { min: 5, max: 13 }, etanol: { min: 6, max: 12 } },
      },
      {
        escopo: 'veiculo',
        filialId: null,
        veiculoId: V2,
        ativo: true,
        versao: 1,
        faixasKmL: { etanol: { min: 7, max: 9 } },
      },
    ]),
  };
  const servico = new AbastecimentosService(repo as unknown as AbastecimentosRepositorio);

  it('lista repassa os filtros', async () => {
    await servico.listar({ limite: 10, offset: 0 }, SERVICO);
    expect(repo.listar).toHaveBeenCalledWith({ limite: 10, offset: 0 }, { vazio: false });
  });

  it('consumo por veículo com a faixa da regra mais específica', async () => {
    const [diesel, flex] = await servico.consumo({}, SERVICO);
    expect(diesel).toMatchObject({
      placa: 'AAA1A11',
      faixa: { min: 5, max: 13 },
      kmRodado: 400,
      kmPorLitro: 4,
      foraDaFaixa: true,
    });
    // flex abasteceu etanol: faixa de etanol da regra do próprio veículo
    expect(flex).toMatchObject({
      placa: 'BBB2B22',
      combustivel: 'flex',
      faixa: { min: 7, max: 9 },
      recusados: 1,
      kmPorLitro: 10,
      foraDaFaixa: true,
    });
  });

  describe('escopo por setor (C4)', () => {
    const SETOR = '7a000000-0000-4000-8000-0000000000d1';
    const gestor = (departamentoIds: string[], filialId: string | null = F1) =>
      ({
        ...SERVICO,
        tipo: 'pessoa',
        logtoId: 'sub-gil',
        papeis: ['gestor_filial'],
        filialId,
        departamentoIds,
      }) as Autenticado;

    it('gestor: o repositório recebe a filial e os setores dele (pelo veículo)', async () => {
      repo.listar.mockClear();
      repo.paraConsumo.mockClear();
      await servico.listar({ limite: 10, offset: 0 }, gestor([SETOR]));
      await servico.consumo({}, gestor([SETOR]));
      const restricao = {
        filialIds: [F1],
        departamentoIds: [SETOR],
        incluirSemDepartamento: true,
        vazio: false,
      };
      expect(repo.listar).toHaveBeenCalledWith({ limite: 10, offset: 0 }, restricao);
      expect(repo.paraConsumo).toHaveBeenCalledWith({}, restricao);
    });

    it('filial fora do escopo ou gestor sem filial: vazio, sem consultar', async () => {
      repo.listar.mockClear();
      repo.paraConsumo.mockClear();
      const outra = '7a000000-0000-4000-8000-000000000002';
      expect(await servico.listar({ limite: 10, offset: 0, filialId: outra }, gestor([]))).toEqual(
        [],
      );
      expect(await servico.consumo({ filialId: outra }, gestor([SETOR]))).toEqual([]);
      expect(await servico.consumo({}, gestor([SETOR], null))).toEqual([]);
      expect(repo.listar).not.toHaveBeenCalled();
      expect(repo.paraConsumo).not.toHaveBeenCalled();
    });
  });
});
