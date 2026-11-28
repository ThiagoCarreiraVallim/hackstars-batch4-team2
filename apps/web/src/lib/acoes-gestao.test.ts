import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.fn();
const obterSessao = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('./sessao', () => ({ obterSessao }));

const { acaoCadastrarOs, acaoCadastrarSubunidade, acaoSalvarRegras } =
  await import('./acoes-gestao');
const { reiniciarConfiguracoes, reiniciarOrdensServico } = await import('./dados');

const form = (dados: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(dados)) f.set(k, v);
  return f;
};
const gestora = { id: 'u1', nome: 'Ana Ribeiro', roles: ['gestao_frota'] };
const inicial = { ok: null };

describe('ações da gestão', () => {
  beforeEach(() => {
    reiniciarOrdensServico();
    reiniciarConfiguracoes();
    obterSessao.mockResolvedValue(gestora);
  });
  afterEach(() => vi.clearAllMocks());

  it('cadastra OS e revalida o quadro de chamados', async () => {
    const r = await acaoCadastrarOs(
      inicial,
      form({
        placa: 'QBX4F21',
        tipo: 'corretiva',
        descricao: 'Troca da bateria',
        prestador: '',
        custo: '650',
        km: '',
        data: '2026-11-28',
        chamado: '',
      }),
    );
    expect(r).toEqual({ ok: true, mensagem: 'OS #1044 cadastrada para QBX-4F21.' });
    expect(revalidatePath).toHaveBeenCalledWith('/chamados');
  });

  it('devolve erros por campo sem revalidar', async () => {
    const r = await acaoCadastrarOs(inicial, form({ placa: 'x' }));
    expect(r.ok).toBe(false);
    expect(r.erros?.placa).toBeDefined();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('nega sem o escopo, no servidor', async () => {
    obterSessao.mockResolvedValue({ id: 'u2', nome: 'João', roles: ['condutor'] });
    expect((await acaoCadastrarOs(inicial, form({}))).ok).toBe(false);
    expect((await acaoSalvarRegras(inicial, form({}))).mensagem).toContain('não pode');
    obterSessao.mockResolvedValue(null);
    expect((await acaoCadastrarSubunidade(inicial, form({}))).ok).toBe(false);
  });

  it('salva regras F14 e cadastra subunidade', async () => {
    const r = await acaoSalvarRegras(
      inicial,
      form({
        janelaInicio: '05:00',
        janelaFim: '21:00',
        intervalo: '120',
        maximoDia: '3',
        etanolMin: '6',
        etanolMax: '12',
        gasolinaMin: '9',
        gasolinaMax: '13',
        dieselMin: '5',
        dieselMax: '13',
      }),
    );
    expect(r.ok).toBe(true);
    const s = await acaoCadastrarSubunidade(
      inicial,
      form({ tipo: 'centro_custo', codigo: 'CC-9000', nome: 'Projetos' }),
    );
    expect(s).toEqual({ ok: true, mensagem: 'Centro de custo CC-9000 · Projetos cadastrada.' });
    expect(revalidatePath).toHaveBeenCalledWith('/configuracoes');
  });
});
