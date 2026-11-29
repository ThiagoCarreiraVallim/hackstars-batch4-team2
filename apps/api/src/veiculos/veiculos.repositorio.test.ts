// Postgres real (DATABASE_URL_TESTE, banco migrado e com `pnpm db:seed`). Sem a variável: skipped.
import { contratos } from '@frota/db';
import { afterAll, describe, expect, it } from 'vitest';
import { conectarTeste, describeComBanco } from '../__fixtures__/banco';
import { VeiculosRepositorioDrizzle, paraResposta } from './veiculos.repositorio';
import { filtrosVeiculosSchema } from './veiculos.schema';

describe('paraResposta', () => {
  const base = {
    id: 'c1000000-0000-4000-8000-000000000005',
    placa: 'RQP3E45',
    codigoPrime: 5,
    vinculoPrime: 'locado',
    tipoPrime: 'PASSEIO',
    prefixo: null,
    saldoContratado: 800,
    saldoRestante: 120,
    primeAtualizadoEm: new Date('2026-11-01T12:00:00Z'),
    cartaoFinal: null,
    origemDado: 'prime_anonimizado',
  } as unknown as Parameters<typeof paraResposta>[0]['v'];

  it('monta o bloco do Prime com unidade e subunidade', () => {
    const r = paraResposta({
      v: base,
      tanque: null,
      contrato: null,
      unidade: 'SIN01',
      subunidade: 'SIN01 - SERVICOS',
    });
    expect(r.prime).toEqual({
      codigo: 5,
      unidade: 'SIN01',
      subunidade: 'SIN01 - SERVICOS',
      vinculo: 'locado',
      tipo: 'PASSEIO',
      prefixo: null,
      saldoContratado: 800,
      saldoRestante: 120,
      atualizadoEm: new Date('2026-11-01T12:00:00Z'),
    });
    expect(r.origemDado).toBe('prime_anonimizado');
  });

  it('sem código do Prime, prime = null', () => {
    expect(
      paraResposta({ v: { ...base, codigoPrime: null }, tanque: null, contrato: null }).prime,
    ).toBeNull();
  });
});

describeComBanco('VeiculosRepositorioDrizzle (Postgres real)', () => {
  const conexao = conectarTeste();
  const repo = new VeiculosRepositorioDrizzle(conexao.db);
  afterAll(() => conexao.sql.end());

  it('acha o Polo do seed com tanque, contrato e cartão', async () => {
    const polo = await repo.porPlaca('RQP3E45');
    expect(polo).toMatchObject({
      modelo: 'Polo',
      capacidadeTanqueL: 52,
      contrato: 'localiza',
      cartao: { final: '5093', status: 'liberado' },
      prime: { unidade: 'SIN01', subunidade: 'SIN01 - SERVICOS', codigo: expect.any(Number) },
      origemDado: 'simulado',
    });
  });

  it('filtra por filial, situação, contrato e busca', async () => {
    const polo = (await repo.porPlaca('RQP3E45'))!;
    const daFilial = await repo.listar(filtrosVeiculosSchema.parse({ filialId: polo.filialId }));
    expect(daFilial.every((v) => v.filialId === polo.filialId)).toBe(true);
    const localiza = await repo.listar(filtrosVeiculosSchema.parse({ contrato: 'localiza' }));
    expect(localiza.length).toBeGreaterThan(0);
    expect(localiza.every((v) => v.contrato === 'localiza')).toBe(true);
    const busca = await repo.listar(filtrosVeiculosSchema.parse({ busca: 'rqp-3e' }));
    expect(busca.map((v) => v.placa)).toContain('RQP3E45');
  });

  it('usa o tanque do modelo quando o veículo não tem', async () => {
    const strada = (
      await repo.listar(filtrosVeiculosSchema.parse({ busca: 'Strada', limite: 500 }))
    ).find((v) => v.origemDado === 'simulado');
    expect(strada?.capacidadeTanqueL).toBe(58);
  });

  it('cria com contrato e atualiza', async () => {
    const polo = (await repo.porPlaca('RQP3E45'))!;
    const letra = () => String.fromCharCode(65 + Math.floor(Math.random() * 26));
    const digitos = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    const agora = new Date();
    const novo = await repo.criar(
      {
        placa: `TS${letra()}${digitos[0]}${letra()}${digitos.slice(1)}`,
        marca: 'Fiat',
        modelo: 'Uno',
        ano: 2021,
        filialId: polo.filialId,
        departamentoId: polo.departamentoId,
        situacao: 'ativo',
        kmAtual: 10,
        uso: 'individual',
        exigirDocumentacao: false,
        contrato: 'proprio',
      },
      agora,
    );
    expect(novo).toMatchObject({ contrato: 'proprio', capacidadeTanqueL: 48, cartao: null });
    const alterado = await repo.atualizar(novo.id, { kmAtual: 20, cartaoFinal: '1234' }, agora);
    expect(alterado).toMatchObject({ kmAtual: 20, cartao: { final: '1234' } });
    expect(
      await repo.atualizar('00000000-0000-4000-8000-000000000000', { kmAtual: 1 }, agora),
    ).toBeNull();
  });

  it('contrato trocado no mesmo dia: vale e filtra pelo vigente', async () => {
    const polo = (await repo.porPlaca('RQP3E45'))!;
    const letra = () => String.fromCharCode(65 + Math.floor(Math.random() * 26));
    const digitos = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    const placa = `TT${letra()}${digitos[0]}${letra()}${digitos.slice(1)}`;
    const agora = new Date();
    const novo = await repo.criar(
      {
        placa,
        marca: 'Fiat',
        modelo: 'Uno',
        ano: 2021,
        filialId: polo.filialId,
        departamentoId: polo.departamentoId,
        situacao: 'ativo',
        kmAtual: 10,
        uso: 'individual',
        exigirDocumentacao: false,
        contrato: 'proprio',
      },
      agora,
    );
    await conexao.db
      .insert(contratos)
      .values({ veiculoId: novo.id, tipo: 'localiza', inicio: agora });
    expect((await repo.porId(novo.id))?.contrato).toBe('localiza');
    const filtro = (contrato: string) =>
      repo
        .listar(filtrosVeiculosSchema.parse({ busca: placa, contrato }))
        .then((l) => l.map((v) => v.placa));
    expect(await filtro('localiza')).toEqual([placa]);
    expect(await filtro('proprio')).toEqual([]);
  });
});
