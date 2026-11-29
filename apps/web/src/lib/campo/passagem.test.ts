import { describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { ApiError } from './api';
import {
  avisoPassagem,
  candidato,
  carregarPassagem,
  hrefModo,
  lerModo,
  registrarPassagem,
  type CandidatoPassagem,
} from './passagem';

const EU = 'c0000000-0000-4000-8000-000000000001';
const OUTRO = 'c0000000-0000-4000-8000-000000000002';
const VENCIDO = 'c0000000-0000-4000-8000-000000000003';
const CHAVE = '7b0f9d7e-2f4c-4d1e-9a51-0c6a3e1c2b10';
const veiculo = { id: 'v1', placa: 'TST1A23', marca: 'Marca', modelo: 'Picape', kmAtual: 18_000 };
const vinc = (pessoaId: string, nome: string, cnhSituacao: string, cnhValidade: string | null) =>
  ({ pessoaId, nome, principal: false, cnhSituacao, cnhValidade }) as never;

describe('modo e candidatos', () => {
  it('lê o modo da URL (padrão: peguei)', () => {
    expect(lerModo({ modo: 'passar' })).toBe('passar');
    expect(lerModo({ modo: 'x' })).toBe('peguei');
    expect(lerModo({})).toBe('peguei');
    expect(hrefModo('devolvi')).toBe('/campo/passagem?modo=devolvi');
  });

  it('selo da CNH: vencida não recebe; vence, válida e sem validade recebem', () => {
    expect(candidato(vinc(OUTRO, 'A', 'vencida', '2026-11-02'))).toMatchObject({
      podeReceber: false,
      tom: 'critico',
      validade: 'vencida em 11/2026',
    });
    expect(candidato(vinc(OUTRO, 'A', 'vencida', null)).validade).toBe('vencida');
    expect(candidato(vinc(OUTRO, 'A', 'vence_30d', '2026-12-10'))).toMatchObject({
      podeReceber: true,
      tom: 'atencao',
      validade: 'vence em 12/2026',
    });
    expect(candidato(vinc(OUTRO, 'A', 'vence_30d', null)).validade).toBe('vence em breve');
    expect(candidato(vinc(OUTRO, 'A', 'valida', '2029-08-15'))).toMatchObject({
      podeReceber: true,
      tom: 'ok',
      validade: 'válida até 08/2029',
    });
    expect(candidato(vinc(OUTRO, 'A', 'valida', null)).validade).toBe('válida');
    expect(candidato(vinc(OUTRO, 'A', 'sem_dado', null))).toMatchObject({
      podeReceber: true,
      tom: 'neutro',
    });
  });

  it('aviso conforme o modo e com quem o veículo está', () => {
    const comigo = { comVoce: true } as never;
    const comOutro = { comVoce: false } as never;
    expect(avisoPassagem('peguei', comigo)).toMatch(/já está com você/);
    expect(avisoPassagem('peguei', null)).toBeNull();
    expect(avisoPassagem('devolvi', comOutro)).toMatch(/não está com você/);
    expect(avisoPassagem('devolvi', comigo)).toBeNull();
    expect(avisoPassagem('passar', null)).toMatch(/Só quem está com o veículo/);
    expect(avisoPassagem('passar', comigo)).toBeNull();
  });
});

describe('carregarPassagem', () => {
  it('junta posse e vinculados, sem a pessoa da sessão', async () => {
    const api = {
      posseAberta: vi.fn().mockResolvedValue({
        id: 'p1',
        veiculoId: 'v1',
        condutorId: EU,
        condutorNome: 'Eu Teste',
        inicio: new Date('2026-11-27T11:00:00Z'),
        kmInicio: null,
      }),
      condutoresDoVeiculo: vi
        .fn()
        .mockResolvedValue([vinc(EU, 'Eu', 'valida', null), vinc(OUTRO, 'Outro', 'valida', null)]),
    };
    const r = await carregarPassagem(api, { condutorId: EU, veiculo });
    expect(r).toMatchObject({
      ok: true,
      dados: {
        veiculo: { id: 'v1', descricao: 'Marca Picape', kmAtual: 18_000 },
        posse: { comVoce: true, condutorNome: 'Eu Teste' },
        candidatos: [{ id: OUTRO, nome: 'Outro' }],
      },
    });
    api.posseAberta.mockResolvedValue(null);
    const sem = await carregarPassagem(api, {
      condutorId: EU,
      veiculo: { ...veiculo, marca: null },
    });
    expect(sem).toMatchObject({
      ok: true,
      dados: { posse: null, veiculo: { descricao: 'Picape' } },
    });
  });

  it('403, outro erro, fora do contrato e bug', async () => {
    const falha = (e: unknown) => ({
      posseAberta: () => Promise.reject(e),
      condutoresDoVeiculo: async () => [],
    });
    const ctx = { condutorId: EU, veiculo };
    expect(await carregarPassagem(falha(new ApiError(403, 'sem')), ctx)).toEqual({
      ok: false,
      proibido: true,
      mensagem: 'sem',
    });
    expect(await carregarPassagem(falha(new ApiError(502, 'fora')), ctx)).toMatchObject({
      proibido: false,
    });
    expect(await carregarPassagem(falha(new ZodError([])), ctx)).toMatchObject({
      mensagem: 'A API respondeu fora do formato esperado.',
    });
    await expect(carregarPassagem(falha(new Error('bug')), ctx)).rejects.toThrow('bug');
  });
});

describe('registrarPassagem', () => {
  const candidatos: CandidatoPassagem[] = [
    candidato(vinc(OUTRO, 'Outro Teste', 'valida', '2029-08-15')),
    candidato(vinc(VENCIDO, 'Vencido Teste', 'vencida', '2026-11-02')),
  ];
  const ctx = { condutorId: EU, veiculo: { id: 'v1', placa: 'TST1A23' }, candidatos };
  const montar = () => ({
    registrarUtilizacao: vi.fn().mockResolvedValue(undefined),
    passarVeiculo: vi.fn().mockResolvedValue(undefined),
  });
  const base = { chave: CHAVE, km: '18.050', combustivel: '3/4' };

  it('peguei: saída com itinerário e finalidade, condutor da sessão e chave', async () => {
    const api = montar();
    const r = await registrarPassagem(api, ctx, {
      ...base,
      modo: 'peguei',
      itinerario: 'Sinop → Sorriso',
      finalidade: 'visita a cliente',
    });
    expect(r).toEqual({
      ok: true,
      modo: 'peguei',
      mensagem: 'Pronto: seu período de uso do TST-1A23 começou agora.',
    });
    expect(api.registrarUtilizacao).toHaveBeenCalledWith(
      {
        veiculo_id: 'v1',
        condutor_id: EU,
        tipo: 'saida',
        km: 18_050,
        combustivel: '3/4',
        origem: 'web',
        itinerario: 'Sinop → Sorriso',
        finalidade: 'visita a cliente',
      },
      CHAVE,
    );
  });

  it('devolvi: retorno com a declaração', async () => {
    const api = montar();
    const r = await registrarPassagem(api, ctx, { ...base, modo: 'devolvi', declaracao: 'on' });
    expect(r.ok).toBe(true);
    expect(api.registrarUtilizacao.mock.calls[0]![0]).toMatchObject({
      tipo: 'retorno',
      declaracao_devolucao: true,
    });
  });

  it('passar: só para quem pode dirigir, com as duas confirmações', async () => {
    const api = montar();
    const passar = { ...base, modo: 'passar', confirmaEntrega: 'on', confirmaRecebe: 'on' };
    const r = await registrarPassagem(api, ctx, { ...passar, para: OUTRO });
    expect(r).toMatchObject({
      ok: true,
      mensagem: 'Pronto: Outro Teste está com o TST-1A23 desde agora.',
    });
    expect(api.passarVeiculo).toHaveBeenCalledWith({
      veiculo_id: 'v1',
      para_condutor_id: OUTRO,
      km: 18_050,
    });
    for (const para of [VENCIDO, 'qualquer']) {
      expect(await registrarPassagem(api, ctx, { ...passar, para })).toMatchObject({
        ok: false,
        erros: { para: expect.any(String) },
      });
    }
    expect(api.passarVeiculo).toHaveBeenCalledTimes(1);
  });

  it('erros por campo: km, combustível, confirmações e textos curtos', async () => {
    const api = montar();
    const r = await registrarPassagem(api, ctx, {
      modo: 'peguei',
      chave: CHAVE,
      km: '',
      itinerario: 'a',
      finalidade: '',
    });
    expect(r).toMatchObject({
      ok: false,
      erros: {
        km: 'Informe o hodômetro.',
        combustivel: 'Marque o combustível no tanque.',
        itinerario: expect.any(String),
        finalidade: expect.any(String),
      },
    });
    const semConfirmar = await registrarPassagem(api, ctx, {
      ...base,
      modo: 'passar',
      para: OUTRO,
    });
    expect(semConfirmar.erros).toMatchObject({
      confirmaEntrega: 'Confirme para continuar.',
      confirmaRecebe: 'Confirme para continuar.',
    });
    expect((await registrarPassagem(api, ctx, { ...base, modo: 'devolvi' })).erros).toMatchObject({
      declaracao: 'Confirme para continuar.',
    });
    expect((await registrarPassagem(api, ctx, { ...base })).erros).toHaveProperty('modo');
    expect(api.registrarUtilizacao).not.toHaveBeenCalled();
  });

  it('recusa da API vira mensagem; bug sobe', async () => {
    const api = montar();
    api.registrarUtilizacao.mockRejectedValue(new ApiError(404, 'Veículo não encontrado.'));
    const r = await registrarPassagem(api, ctx, { ...base, modo: 'devolvi', declaracao: 'on' });
    expect(r).toEqual({ ok: false, mensagem: 'Não deu para registrar: Veículo não encontrado.' });
    api.registrarUtilizacao.mockRejectedValue(new ApiError(403, ''));
    expect(
      (await registrarPassagem(api, ctx, { ...base, modo: 'devolvi', declaracao: 'on' })).mensagem,
    ).toBe('Seu perfil não pode registrar isto.');
    api.registrarUtilizacao.mockRejectedValue(new Error('bug'));
    await expect(
      registrarPassagem(api, ctx, { ...base, modo: 'devolvi', declaracao: 'on' }),
    ).rejects.toThrow('bug');
  });
});
