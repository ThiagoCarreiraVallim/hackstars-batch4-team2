import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NAO_EXISTE, PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { pessoa } from '../__fixtures__/ficha-veiculo';
import { UtilizacoesRepositorioFalso } from '../__fixtures__/utilizacoes';
import { FILIAL_SINOP } from '../__fixtures__/veiculos';
import { SERVICO } from '../auth/usuario-atual';
import { Repetido } from '../comum/idempotencia.interceptor';
import type { AuditoriaService } from '../core/auditoria.service';
import { UtilizacoesService, motivoNaoPodeReceber } from './utilizacoes.service';
import {
  criarUtilizacaoSchema,
  filtrosPossesSchema,
  filtrosUtilizacoesSchema,
  passagemSchema,
} from './utilizacoes.schema';

const saida = (condutorId: string, idMensagem: string, km = 18_300) =>
  criarUtilizacaoSchema.parse({
    veiculoId: VEICULOS.uno,
    condutorId,
    tipo: 'saida',
    km,
    combustivel: '3/4',
    itinerario: 'Sinop → Sorriso',
    finalidade: 'visita a cliente',
    idMensagem,
  });

describe('UtilizacoesService', () => {
  let repo: UtilizacoesRepositorioFalso;
  let registrar: ReturnType<typeof vi.fn>;
  let servico: UtilizacoesService;

  beforeEach(() => {
    repo = new UtilizacoesRepositorioFalso();
    registrar = vi.fn().mockResolvedValue(undefined);
    servico = new UtilizacoesService(repo, { registrar } as unknown as AuditoriaService);
  });

  it('saída exige itinerário e finalidade', async () => {
    const semRota = { ...saida(PESSOAS.maria, 'w0'), itinerario: null, finalidade: undefined };
    await expect(servico.registrar(semRota, 'servico')).rejects.toBeInstanceOf(BadRequestException);
    try {
      await servico.registrar(semRota, 'servico');
    } catch (erro) {
      const corpo = (erro as BadRequestException).getResponse() as { erros: { campo: string }[] };
      expect(corpo.erros.map((e) => e.campo)).toEqual(['itinerario', 'finalidade']);
    }
  });

  it('peguei abre a posse, devolvi liga à saída e fecha; km vira registro', async () => {
    const s = (await servico.registrar(saida(PESSOAS.maria, 'w1'), 'servico')) as {
      id: string;
      posse: { condutorId: string; fim: Date | null } | null;
    };
    expect(s.posse).toMatchObject({ condutorId: PESSOAS.maria, fim: null });
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'utilizacao.saida', entidadeId: s.id }),
    );

    const r = (await servico.registrar(
      criarUtilizacaoSchema.parse({
        veiculoId: VEICULOS.uno,
        condutorId: PESSOAS.maria,
        tipo: 'retorno',
        km: 18_420,
        combustivel: '1/2',
        declaracaoDevolucao: true,
        idMensagem: 'w2',
      }),
      'servico',
    )) as { saidaId: string; posse: unknown };
    expect(r.saidaId).toBe(s.id);
    expect(r.posse).toBeNull();
    expect(repo.kms.map((k) => k.km)).toEqual([18_300, 18_420]);
  });

  it('outro condutor pega: encerra a posse anterior', async () => {
    await servico.registrar(saida(PESSOAS.maria, 'w1'), 'servico');
    await servico.registrar(saida(PESSOAS.carlos, 'w2', 18_500), 'servico');
    const abertas = await servico.posses(filtrosPossesSchema.parse({ abertas: 'true' }));
    expect(abertas.map((p) => p.condutorId)).toEqual([PESSOAS.carlos]);
    expect(repo.possesLista[0]).toMatchObject({ kmFim: 18_500 });
  });

  it('repetir id_mensagem devolve Repetido com a posse atual', async () => {
    await servico.registrar(saida(PESSOAS.maria, 'w1'), 'servico');
    const repetida = await servico.registrar(saida(PESSOAS.maria, 'w1'), 'servico');
    expect(repetida).toBeInstanceOf(Repetido);
    expect(
      (repetida as Repetido<{ posse: { condutorId: string } }>).registro.posse.condutorId,
    ).toBe(PESSOAS.maria);
    expect(await servico.listar(filtrosUtilizacoesSchema.parse({}))).toHaveLength(1);
  });

  it('passagem encerra a posse atual, abre a do próximo e audita', async () => {
    await servico.registrar(saida(PESSOAS.maria, 'w1'), 'servico');
    const p = await servico.passar(
      passagemSchema.parse({ veiculoId: VEICULOS.uno, paraCondutorId: PESSOAS.carlos, km: 18_350 }),
      'sub-ana',
    );
    expect(p.encerrada).toMatchObject({ condutorId: PESSOAS.maria, kmFim: 18_350 });
    expect(p.aberta).toMatchObject({ condutorId: PESSOAS.carlos, kmInicio: 18_350 });
    expect(registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        acao: 'posse.passada',
        dados: expect.objectContaining({ de: PESSOAS.maria, para: PESSOAS.carlos }),
      }),
    );
  });

  it('motivoNaoPodeReceber: inativo, bloqueado, CNH vencida; sem validade passa', () => {
    const agora = new Date('2026-11-28T15:00:00Z');
    const base = {
      id: PESSOAS.carlos,
      filialId: 'f',
      departamentoId: null,
      ativo: true,
      cadastroBloqueado: false,
      cnhValidade: new Date('2026-11-28T00:00:00Z'),
    };
    expect(motivoNaoPodeReceber(base, agora)).toBeNull();
    expect(motivoNaoPodeReceber({ ...base, cnhValidade: null }, agora)).toBeNull();
    expect(motivoNaoPodeReceber({ ...base, ativo: false }, agora)).toMatch(/inativo/);
    expect(motivoNaoPodeReceber({ ...base, cadastroBloqueado: true }, agora)).toMatch(/bloqueado/);
    expect(
      motivoNaoPodeReceber({ ...base, cnhValidade: new Date('2026-11-27T00:00:00Z') }, agora),
    ).toMatch(/vencida/);
  });

  it('pela sessão: veículo fora da área 404, uso de outro 403; gestão de frota pode', async () => {
    const condutor = pessoa('condutor', { condutorId: PESSOAS.maria, filialId: FILIAL_SINOP });
    await servico.registrar(saida(PESSOAS.maria, 'w8'), condutor);
    await expect(servico.registrar(saida(PESSOAS.carlos, 'w9'), condutor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      servico.registrar(saida(PESSOAS.maria, 'w10'), pessoa('condutor', { filialId: 'outra' })),
    ).rejects.toBeInstanceOf(NotFoundException);
    const frota = pessoa('gestao_frota');
    const r = await servico.registrar(saida(PESSOAS.carlos, 'w11'), frota);
    expect(r).toMatchObject({ condutorId: PESSOAS.carlos });
    expect(registrar).toHaveBeenLastCalledWith(
      expect.objectContaining({ atorId: 'sub-gestao_frota' }),
    );
    // serviço (agente) não tem área nem dono
    await servico.registrar(saida(PESSOAS.carlos, 'w12'), SERVICO);
  });

  it('passagem pela sessão: fixo exige veiculos:editar; quem recebe na área e apto', async () => {
    const gestor = pessoa('gestor_filial', { filialId: FILIAL_SINOP });
    const dados = (extra = {}) =>
      passagemSchema.parse({ veiculoId: VEICULOS.uno, paraCondutorId: PESSOAS.carlos, ...extra });
    // condutor só passa o veículo que está com ele
    const maria = pessoa('condutor', { condutorId: PESSOAS.maria, filialId: FILIAL_SINOP });
    await expect(servico.passar(dados(), maria)).rejects.toBeInstanceOf(ForbiddenException);
    await servico.registrar(saida(PESSOAS.maria, 'w30'), maria);
    expect((await servico.passar(dados(), maria)).aberta.condutorId).toBe(PESSOAS.carlos);
    await expect(servico.passar(dados(), maria)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(servico.passar(dados({ fixo: true }), gestor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      servico.passar(dados({ paraCondutorId: NAO_EXISTE }), gestor),
    ).rejects.toBeInstanceOf(NotFoundException);
    repo.condutores.set(PESSOAS.carlos, {
      id: PESSOAS.carlos,
      filialId: 'outra',
      departamentoId: null,
      ativo: true,
      cadastroBloqueado: false,
      cnhValidade: null,
    });
    await expect(servico.passar(dados(), gestor)).rejects.toBeInstanceOf(NotFoundException);
    // chamada interna (string) não olha a área, mas continua exigindo quem possa dirigir
    expect((await servico.passar(dados(), 'servico')).aberta.condutorId).toBe(PESSOAS.carlos);
    repo.condutores.set(PESSOAS.carlos, {
      id: PESSOAS.carlos,
      filialId: FILIAL_SINOP,
      departamentoId: null,
      ativo: false,
      cadastroBloqueado: false,
      cnhValidade: null,
    });
    await expect(servico.passar(dados(), gestor)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    expect(
      (
        await servico.passar(
          dados({ fixo: true, paraCondutorId: PESSOAS.maria }),
          pessoa('gestao_frota'),
        )
      ).aberta.condutorId,
    ).toBe(PESSOAS.maria);
  });

  it('posses: C4 restringe pela área do veículo', async () => {
    await servico.registrar(saida(PESSOAS.maria, 'w20'), 'servico');
    expect(await servico.posses(filtrosPossesSchema.parse({}), { filialIds: [] })).toEqual([]);
    expect(await servico.posses(filtrosPossesSchema.parse({}), { filialIds: ['outra'] })).toEqual(
      [],
    );
    const minhas = await servico.posses(filtrosPossesSchema.parse({}), {
      filialIds: [FILIAL_SINOP],
    });
    expect(minhas).toHaveLength(1);
    expect(minhas[0]).toHaveProperty('condutorNome');
  });
});
