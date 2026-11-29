import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DESENVOLVIMENTO, type Autenticado } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import type { ConciliacaoRepositorio } from './conciliacao.repositorio';
import type { DadosConciliacao, VeiculoConciliacao } from './conciliacao.schema';
import { ConciliacaoService, fontesRastreador, montarLinhas, resumir } from './conciliacao.service';

const AGORA = new Date('2026-11-28T12:00:00Z');
const veiculo = (id: string, placa: string, filialId = 'f1'): VeiculoConciliacao => ({
  id,
  placa,
  empresaId: 'e1',
  filialId,
  filial: 'Sinop',
  departamentoId: 'd1',
  departamento: 'Serviços',
});
const V = [veiculo('v1', 'AAA1A11'), veiculo('v2', 'BBB2B22'), veiculo('v3', 'CCC3C33')];
const DADOS: DadosConciliacao = {
  abastecido: [
    { veiculoId: 'v1', minimo: 10_000, maximo: 12_000, leituras: 4 },
    { veiculoId: 'v2', minimo: 5_000, maximo: 5_000, leituras: 1 },
  ],
  informado: [{ veiculoId: 'v1', minimo: 10_100, maximo: 11_900, leituras: 3 }],
  rastreado: [
    { veiculoId: 'v1', km: 1_500, fontes: ['mobi7'], importadoEm: new Date('2026-11-20') },
    {
      veiculoId: 'v2',
      km: 800,
      fontes: ['mobi7', 'sigasul'],
      importadoEm: new Date('2026-11-25'),
    },
  ],
  faturado: [{ veiculoId: 'v2', km: 700, ordens: 2 }],
  aprovacoes: [],
};

describe('montarLinhas e resumir', () => {
  it('aplica conciliarKm por veículo, ordena pelo maior desvio e ignora quem não tem dado', () => {
    const linhas = montarLinhas(V, DADOS, 10);
    expect(linhas.map((l) => l.placa)).toEqual(['AAA1A11', 'BBB2B22']);
    expect(linhas[0]).toMatchObject({
      kmAbastecido: 2_000,
      kmRastreado: 1_500,
      kmFaturado: null,
      kmInformado: 1_800,
      status: 'divergente',
      maiorDesvioPct: 33.3,
    });
    // uma leitura só de hodômetro não dá km abastecido
    expect(linhas[1]).toMatchObject({
      kmAbastecido: null,
      kmFaturado: 700,
      ordensServico: 2,
      status: 'divergente',
      maiorDesvioPct: 12.5,
    });
    expect(resumir(linhas)).toEqual({
      veiculosComDados: 2,
      veiculosComDesvio: 2,
      aprovados: 0,
      kmRastreado: 2_300,
      kmFaturado: 700,
      kmSemOs: 100,
    });
    expect(fontesRastreador(DADOS)).toEqual([
      { fonte: 'mobi7', importadoEm: new Date('2026-11-25') },
      { fonte: 'sigasul', importadoEm: new Date('2026-11-25') },
    ]);
  });

  it('aprovado sai da contagem de desvios', () => {
    const aprovado = {
      ...DADOS,
      aprovacoes: [
        {
          veiculoId: 'v1',
          mes: '2026-11',
          kmAbastecido: 2_000,
          kmRastreado: 1_500,
          kmFaturado: null,
          maiorDesvioPct: 33.3,
          justificativa: 'Rastreador desligado',
          aprovadoPor: 'sub',
          aprovadoEm: AGORA,
        },
      ],
    };
    const linhas = montarLinhas(V, aprovado, 10);
    expect(linhas[0]!.aprovacao).toMatchObject({ justificativa: 'Rastreador desligado' });
    expect(resumir(linhas)).toMatchObject({ veiculosComDesvio: 1, aprovados: 1 });
  });
});

function criar(dados: DadosConciliacao = DADOS) {
  const repo = {
    veiculos: vi.fn().mockResolvedValue(V),
    dados: vi.fn().mockResolvedValue(dados),
    aprovar: vi.fn(async (a) => a),
  };
  const registrar = vi.fn().mockResolvedValue(undefined);
  const servico = new ConciliacaoService(
    repo as unknown as ConciliacaoRepositorio,
    { registrar } as unknown as AuditoriaService,
  );
  return { repo, registrar, servico };
}

const gestor: Autenticado = {
  ...DESENVOLVIMENTO,
  logtoId: 'sub-gf',
  papeis: ['gestor_filial'],
  filialId: 'f1',
  departamentoIds: [],
};

describe('ConciliacaoService', () => {
  it('lista no mês corrente de Cuiabá, na área da sessão', async () => {
    const { servico, repo } = criar();
    const r = await servico.listar({ toleranciaPct: 10, filialId: 'f9' }, gestor, AGORA);
    expect(r).toMatchObject({ mes: '2026-11', toleranciaPct: 10 });
    expect(repo.veiculos).toHaveBeenCalledWith(expect.objectContaining({ vazio: true }));
    expect(repo.dados).toHaveBeenCalledWith('2026-11', ['v1', 'v2', 'v3']);
    expect(r.linhas).toHaveLength(2);
  });

  it('aprova o desvio com auditoria; 404 fora da área; 409 sem desvio', async () => {
    const { servico, repo, registrar } = criar();
    const feita = await servico.aprovar(
      { veiculoId: 'v1', mes: '2026-11', justificativa: 'Rastreador desligado', toleranciaPct: 10 },
      gestor,
      AGORA,
    );
    expect(feita).toMatchObject({
      kmAbastecido: 2_000,
      aprovadoPor: 'sub-gf',
      maiorDesvioPct: 33.3,
    });
    expect(repo.aprovar).toHaveBeenCalledWith(expect.objectContaining({ veiculoId: 'v1' }), AGORA);
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'conciliacao.aprovada',
        entidade: 'veiculo',
        entidadeId: 'v1',
        atorId: 'sub-gf',
      }),
    );
    await expect(
      servico.aprovar(
        { veiculoId: 'nao', mes: '2026-11', justificativa: 'xxxxx', toleranciaPct: 10 },
        gestor,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      servico.aprovar(
        { veiculoId: 'v1', mes: '2026-11', justificativa: 'xxxxx', toleranciaPct: 50 },
        gestor,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
