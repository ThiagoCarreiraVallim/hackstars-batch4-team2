import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DESENVOLVIMENTO } from '../auth/usuario-atual';
import type { AuditoriaService } from '../core/auditoria.service';
import type { FechamentosRepositorio } from './fechamentos.repositorio';
import type { OrcamentoFilial, RegistroFechamento } from './fechamentos.schema';
import {
  FechamentosService,
  apurar,
  hashPacote,
  jsonCanonico,
  mesAnterior,
  montarLinha,
} from './fechamentos.service';

const AGORA = new Date('2026-12-03T12:00:00Z');
const F1 = { id: 'f1', nome: 'AMZ Sinop', cidade: 'Sinop', empresaId: 'e1', empresa: 'Amazônia' };
const orc = (o: Partial<OrcamentoFilial>): OrcamentoFilial => ({
  filialId: 'f1',
  area: 'Serviços',
  categoria: 'locacao_automovel',
  origem: 'locadora',
  previsto: 1_000,
  realizado: 950,
  ...o,
});

describe('apuração do mês', () => {
  it('mês anterior em Cuiabá', () => {
    expect(mesAnterior(AGORA)).toBe('2026-11');
    expect(mesAnterior(new Date('2026-01-01T03:00:00Z'))).toBe('2025-11');
  });

  it('soma Prime, faturas e notas; aponta o que falta e a diferença do cartão', () => {
    const a = apurar({ filialId: 'f1', valor: 5_000, abastecimentos: 12 }, [
      orc({}),
      orc({ realizado: null, categoria: 'locacao_caminhao' }),
      orc({ origem: 'financeiro_local', categoria: 'arla', previsto: 100, realizado: 80 }),
      orc({ origem: 'financeiro_local', categoria: 'arla', previsto: 0, realizado: null }),
      orc({ origem: 'cartao_prime', categoria: 'combustivel_diesel', realizado: 5_400 }),
    ]);
    expect(a).toMatchObject({
      totalPrime: 5_000,
      totalFaturas: 950,
      totalNotas: 80,
      abastecimentos: 12,
      temDados: true,
    });
    expect(a.pendencias.map((p) => p.tipo)).toEqual(['falta_fatura', 'prime_divergente']);
    expect(a.pendencias[0]!.descricao).toBe(
      'Fatura da locadora sem valor: Serviços · locação de caminhão',
    );
    expect(a.pendencias[1]).toMatchObject({ valor: 400 });
    expect(apurar(undefined, [])).toMatchObject({ temDados: false, pendencias: [] });
    // diferença até 1 % do Prime não é pendência
    expect(
      apurar({ filialId: 'f1', valor: 5_000, abastecimentos: 1 }, [
        orc({ origem: 'cartao_prime', realizado: 5_040 }),
      ]).pendencias,
    ).toEqual([]);
  });

  it('hash não depende da ordem das chaves (jsonb reordena)', () => {
    expect(jsonCanonico({ b: 1, a: [{ d: 2, c: null }], x: undefined })).toBe(
      '{"a":[{"c":null,"d":2}],"b":1}',
    );
    const base = {
      mes: '2026-11',
      filialId: 'f1',
      totalPrime: 1,
      totalFaturas: 2,
      totalNotas: 3,
      divergencias: [{ tipo: 'falta_nota' as const, descricao: 'x', valor: 1 }],
      assinadoPor: 'sub',
      assinadoEm: AGORA,
    };
    const reordenado = {
      ...base,
      divergencias: [{ valor: 1, descricao: 'x', tipo: 'falta_nota' as const }],
    };
    expect(hashPacote(base)).toBe(hashPacote(reordenado));
    expect(hashPacote(base)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashPacote({ ...base, totalPrime: 2 })).not.toBe(hashPacote(base));
  });

  it('situação: coletando, em revisão, pronto, fechado (congelado, confere o hash)', () => {
    const vazio = apurar(undefined, []);
    expect(montarLinha(F1, vazio, undefined).situacao).toBe('coletando');
    const comFalta = apurar(undefined, [orc({ realizado: null })]);
    expect(montarLinha(F1, comFalta, undefined).situacao).toBe('em_revisao');
    const ok = apurar({ filialId: 'f1', valor: 10, abastecimentos: 1 }, [orc({})]);
    expect(montarLinha(F1, ok, undefined)).toMatchObject({ situacao: 'pronto', total: 960 });
    const base = {
      mes: '2026-11',
      filialId: 'f1',
      totalPrime: 99,
      totalFaturas: 0,
      totalNotas: 0,
      divergencias: [],
      assinadoPor: 'sub',
      assinadoEm: AGORA,
    };
    const registro: RegistroFechamento = {
      ...base,
      id: 'r1',
      situacao: 'assinado',
      sha256: hashPacote(base),
      enviadoEm: null,
    };
    expect(montarLinha(F1, ok, registro)).toMatchObject({
      situacao: 'assinado',
      totalPrime: 99,
      hashConfere: true,
      reaberto: false,
    });
    expect(montarLinha(F1, ok, { ...registro, totalPrime: 100 }).hashConfere).toBe(false);
    expect(montarLinha(F1, ok, { ...registro, situacao: 'em_revisao' })).toMatchObject({
      situacao: 'em_revisao',
      totalPrime: 10,
      reaberto: true,
      sha256: null,
    });
  });
});

function criar(o: { orcamento?: OrcamentoFilial[]; registros?: RegistroFechamento[] } = {}) {
  const salvos: RegistroFechamento[] = [];
  const repo = {
    filiais: vi.fn(async (r: { filialIds?: string[]; vazio: boolean }) =>
      r.vazio || (r.filialIds && !r.filialIds.includes('f1')) ? [] : [F1],
    ),
    prime: vi.fn().mockResolvedValue([{ filialId: 'f1', valor: 500, abastecimentos: 3 }]),
    orcamento: vi.fn().mockResolvedValue(o.orcamento ?? [orc({})]),
    registros: vi.fn().mockResolvedValue(o.registros ?? []),
    salvar: vi.fn(async (r) => {
      const salvo = { ...r, id: 'r1', enviadoEm: null };
      salvos.push(salvo);
      return salvo;
    }),
  };
  const registrar = vi.fn().mockResolvedValue(undefined);
  const servico = new FechamentosService(
    repo as unknown as FechamentosRepositorio,
    { registrar } as unknown as AuditoriaService,
  );
  return { repo, registrar, servico, salvos };
}

const frota = { ...DESENVOLVIMENTO, logtoId: 'sub-frota', papeis: ['gestao_frota'] };

describe('FechamentosService', () => {
  it('lista o mês anterior com resumo por situação', async () => {
    const { servico } = criar();
    const r = await servico.listar({}, frota, AGORA);
    expect(r.mes).toBe('2026-11');
    expect(r.resumo).toMatchObject({ filiais: 1, pendencias: 0, total: 1_450 });
    expect(r.resumo.porSituacao).toMatchObject({ pronto: 1, assinado: 0 });
  });

  it('fecha com hash e auditoria; não fecha de novo', async () => {
    const { servico, registrar, salvos } = criar();
    const linha = await servico.fechar({ mes: '2026-11', filialId: 'f1' }, frota, AGORA);
    expect(linha).toMatchObject({
      situacao: 'assinado',
      hashConfere: true,
      assinadoPor: 'sub-frota',
    });
    expect(salvos[0]).toMatchObject({ situacao: 'assinado', totalPrime: 500, totalFaturas: 950 });
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'fechamento.fechado', entidadeId: 'r1' }),
    );
    const { servico: outro } = criar({ registros: [salvos[0]!] });
    await expect(outro.fechar({ mes: '2026-11', filialId: 'f1' }, frota)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('com pendência só fecha com justificativa; filial fora da área é 404', async () => {
    const { servico } = criar({ orcamento: [orc({ realizado: null })] });
    await expect(servico.fechar({ mes: '2026-11', filialId: 'f1' }, frota)).rejects.toThrow(
      /1 pendência/,
    );
    const linha = await servico.fechar(
      { mes: '2026-11', filialId: 'f1', justificativa: 'Fatura chega dia 10' },
      frota,
      AGORA,
    );
    expect(linha.pendencias).toHaveLength(1);
    const gestor = { ...frota, papeis: ['gestor_filial'], filialId: 'f2', departamentoIds: [] };
    await expect(servico.fechar({ mes: '2026-11', filialId: 'f1' }, gestor)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('não fecha mês sem dado', async () => {
    const { servico, repo } = criar({ orcamento: [] });
    repo.prime.mockResolvedValue([]);
    await expect(servico.fechar({ mes: '2026-11', filialId: 'f1' }, frota)).rejects.toThrow(
      /Sem dados/,
    );
  });

  it('reabre com motivo e auditoria; só o que está fechado e não enviado', async () => {
    const fechado: RegistroFechamento = {
      id: 'r1',
      filialId: 'f1',
      mes: '2026-11',
      situacao: 'assinado',
      totalPrime: 500,
      totalFaturas: 950,
      totalNotas: 0,
      divergencias: [],
      sha256: 'a'.repeat(64),
      assinadoPor: 'sub-frota',
      assinadoEm: AGORA,
      enviadoEm: null,
    };
    const { servico, registrar, salvos } = criar({ registros: [fechado] });
    const linha = await servico.reabrir(
      { mes: '2026-11', filialId: 'f1', motivo: 'Nota corrigida' },
      frota,
      AGORA,
    );
    expect(linha).toMatchObject({ situacao: 'em_revisao', reaberto: true });
    expect(salvos[0]).toMatchObject({ situacao: 'em_revisao', sha256: null, assinadoPor: null });
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        acao: 'fechamento.reaberto',
        dados: expect.objectContaining({ motivo: 'Nota corrigida' }),
      }),
    );
    const { servico: aberto } = criar();
    await expect(
      aberto.reabrir({ mes: '2026-11', filialId: 'f1', motivo: 'xxxxx' }, frota),
    ).rejects.toThrow(/não está fechado/);
    const { servico: enviado } = criar({ registros: [{ ...fechado, situacao: 'enviado' }] });
    await expect(
      enviado.reabrir({ mes: '2026-11', filialId: 'f1', motivo: 'xxxxx' }, frota),
    ).rejects.toThrow(/já foi enviado/);
  });
});
