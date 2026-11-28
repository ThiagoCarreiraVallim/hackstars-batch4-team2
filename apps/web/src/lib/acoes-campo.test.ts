import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.fn();
const redirect = vi.fn();
const obterSessao = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('./sessao', () => ({ obterSessao }));

const { acaoAbrirChamado } = await import('./acoes-campo');
const { obterChamadoCampo, reiniciarChamados, reiniciarChamadosCampo } = await import('./dados');

const condutor = { id: 'u1', nome: 'João Pereira', roles: ['condutor'] };
const inicial = { ok: null };

const form = (dados: Record<string, string | Blob>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(dados)) f.set(k, v);
  return f;
};

describe('ação de abrir chamado no /campo', () => {
  beforeEach(() => {
    reiniciarChamados();
    reiniciarChamadosCampo();
    obterSessao.mockResolvedValue(condutor);
  });
  afterEach(() => vi.clearAllMocks());

  it('abre, guarda o áudio como metadado e vai para a confirmação', async () => {
    await acaoAbrirChamado(
      inicial,
      form({
        placa: 'QBX4F21',
        categoria: 'pane',
        descricao: 'Não liga',
        gps: 'negado',
        audio: new File([new Uint8Array(500)], 'audio.webm', { type: 'audio/webm' }),
        foto: new File([], 'vazio.jpg', { type: 'image/jpeg' }),
      }),
    );
    expect(redirect).toHaveBeenCalledWith('/campo/chamado?aberto=319');
    expect(revalidatePath).toHaveBeenCalledWith('/chamados');
    expect(await obterChamadoCampo(319)).toMatchObject({ audio: true, foto: false, gps: 'negado' });
  });

  it('devolve os erros sem redirecionar', async () => {
    const r = await acaoAbrirChamado(inicial, form({ placa: 'QBX4F21' }));
    expect(r.ok).toBe(false);
    expect(r.erros?.categoria).toBe('Escolha o que aconteceu.');
    expect(redirect).not.toHaveBeenCalled();
  });

  it('recusa quem não pode abrir chamado', async () => {
    obterSessao.mockResolvedValue({ id: 'u2', nome: 'Oficina', roles: ['prestador'] });
    const r = await acaoAbrirChamado(inicial, form({ placa: 'QBX4F21', categoria: 'pneu' }));
    expect(r).toEqual({ ok: false, mensagem: 'Seu perfil não pode abrir chamados.' });
  });
});
