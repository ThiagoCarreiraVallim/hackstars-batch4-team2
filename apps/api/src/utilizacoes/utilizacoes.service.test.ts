import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PESSOAS, VEICULOS } from '../__fixtures__/cenario';
import { UtilizacoesRepositorioFalso } from '../__fixtures__/utilizacoes';
import { Repetido } from '../comum/idempotencia.interceptor';
import type { AuditoriaService } from '../core/auditoria.service';
import { UtilizacoesService } from './utilizacoes.service';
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
});
