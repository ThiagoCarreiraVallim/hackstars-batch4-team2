import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configTeste } from './__fixtures__/dados';
import type * as Cliente from './cliente';
import { VisoesSalvasMemoria, type VisaoSalva } from './visoes-salvas';

const sessao = vi.fn();
let loja = new Map<string, VisaoSalva[]>();
const indicadores = {
  gastos: vi.fn(),
  bloqueios: vi.fn(),
};
vi.mock('../sessao', () => ({ obterSessao: () => sessao() }));
vi.mock('./cliente', async (original) => ({
  ...(await original<typeof Cliente>()),
  visoesDaSessao: () => new VisoesSalvasMemoria('teste', () => new Date(), loja),
  indicadoresDaSessao: () => indicadores,
}));

const { apagarVisaoAcao, salvarVisaoAcao, valoresDimensaoAcao } = await import('./acoes');
const { ApiError } = await import('./visoes-salvas');

const config = configTeste();

describe('ações da visão personalizada', () => {
  beforeEach(() => {
    loja = new Map();
    sessao.mockResolvedValue({ papeis: ['gestao_frota'], simulada: true });
  });

  it('salva com nome, com "Visão N" sem nome, e atualiza quando o nome já existe', async () => {
    const r = await salvarVisaoAcao('  Diesel por cidade ', config);
    expect(r).toMatchObject({ ok: true, mensagem: 'Visão salva: Diesel por cidade' });
    const auto = await salvarVisaoAcao('', config);
    expect(auto.ok && auto.salva?.nome).toBe('Visão 2');
    const de = await salvarVisaoAcao('DIESEL POR CIDADE', { ...config, grafico: 'pizza' });
    expect(de).toMatchObject({ ok: true, mensagem: 'Visão atualizada: Diesel por cidade' });
    expect(de.ok && de.visoes).toHaveLength(2);
    expect(de.ok && de.salva?.config.grafico).toBe('pizza');
  });

  it('recusa perfil sem visão, config inválida e nome longo', async () => {
    sessao.mockResolvedValue({ papeis: ['gestor_filial'], simulada: true });
    expect(await salvarVisaoAcao('x', config)).toEqual({
      ok: false,
      mensagem: 'Seu perfil não usa a visão personalizada.',
    });
    expect((await apagarVisaoAcao('x')).ok).toBe(false);
    expect(await valoresDimensaoAcao(config, 'mes')).toEqual({ ok: false });
    sessao.mockResolvedValue(null);
    expect((await salvarVisaoAcao('x', config)).ok).toBe(false);
    sessao.mockResolvedValue({ papeis: ['gestao_frota'], simulada: true });
    expect(await salvarVisaoAcao('x', { versao: 9 })).toEqual({
      ok: false,
      mensagem: 'Configuração da visão inválida.',
    });
    expect(await salvarVisaoAcao('x'.repeat(61), config)).toEqual({
      ok: false,
      mensagem: 'Use até 60 caracteres.',
    });
  });

  it('apaga a visão e devolve a lista; erro da API vira mensagem', async () => {
    const r = await salvarVisaoAcao('A', config);
    const id = r.ok ? r.salva!.id : '';
    expect(await apagarVisaoAcao(id)).toEqual({ ok: true, mensagem: 'Visão apagada.', visoes: [] });
    expect(await apagarVisaoAcao(id)).toEqual({ ok: false, mensagem: 'Visão não encontrada.' });
    expect(await apagarVisaoAcao('')).toEqual({ ok: false, mensagem: 'Visão não encontrada.' });
  });

  it('erro inesperado sobe', async () => {
    const spy = vi
      .spyOn(VisoesSalvasMemoria.prototype, 'listar')
      .mockRejectedValueOnce(new Error('quebrou'));
    await expect(salvarVisaoAcao('A', config)).rejects.toThrow('quebrou');
    spy.mockRejectedValueOnce(new ApiError(502, 'fora'));
    expect(await salvarVisaoAcao('A', config)).toEqual({ ok: false, mensagem: 'fora' });
    spy.mockRestore();
  });

  it('valores de uma dimensão pela C3 (fixture na sessão simulada sem C3)', async () => {
    indicadores.gastos.mockRejectedValue(new ApiError(404, 'x'));
    const r = await valoresDimensaoAcao(config, 'combustivel');
    expect(r).toEqual({
      ok: true,
      valores: [
        { chave: 'diesel', rotulo: 'Diesel' },
        { chave: 'etanol', rotulo: 'Etanol' },
        { chave: 'gasolina', rotulo: 'Gasolina' },
        { chave: '__sem__', rotulo: 'Sem combustível' },
      ],
    });
    indicadores.gastos.mockRejectedValue(new ApiError(500, 'x'));
    expect(await valoresDimensaoAcao(config, 'combustivel')).toEqual({ ok: false });
    expect(await valoresDimensaoAcao({}, 'combustivel')).toEqual({ ok: false });
  });
});
