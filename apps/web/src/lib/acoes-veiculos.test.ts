import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.fn();
const obterSessao = vi.fn();
const api = {
  vincular: vi.fn(),
  enviarCrlv: vi.fn(),
  liberarCrlv: vi.fn(),
  salvarIntervalo: vi.fn(),
  recusarChecklist: vi.fn(),
};
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('./sessao', () => ({ obterSessao }));
vi.mock('./veiculos-api/cliente', () => ({ obterVeiculosApi: () => api }));

const {
  enviarCrlvAcao,
  liberarCrlvAcao,
  recusarChecklistAcao,
  salvarIntervaloAcao,
  vincularCondutoresAcao,
} = await import('./acoes-veiculos');
const { ApiError } = await import('./veiculos-api/api');

const V = 'c1000000-0000-4000-8000-000000000005';
const P1 = 'c0000000-0000-4000-8000-000000000001';
const P2 = 'c0000000-0000-4000-8000-000000000002';
const inicial = { ok: null };
const frota = { id: 'u1', nome: 'Gestora Simulada', roles: ['gestao_frota'] };
const filial = { id: 'u2', nome: 'Gestor Simulado', roles: ['gestor_filial'] };

function form(campos: Record<string, string | string[] | Blob>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) {
    if (Array.isArray(v)) for (const x of v) f.append(k, x);
    else f.set(k, v);
  }
  return f;
}

describe('ações da ficha do veículo', () => {
  beforeEach(() => obterSessao.mockResolvedValue(frota));
  afterEach(() => vi.clearAllMocks());

  it('vincular: sem permissão não chama a API', async () => {
    obterSessao.mockResolvedValue(filial);
    const r = await vincularCondutoresAcao(V, inicial, form({ condutor_ids: [P1] }));
    expect(r).toEqual({ ok: false, mensagem: 'Seu perfil não pode vincular condutores.' });
    expect(api.vincular).not.toHaveBeenCalled();
  });

  it('vincular: valida principal e envia sem repetir', async () => {
    const ruim = await vincularCondutoresAcao(
      V,
      inicial,
      form({ condutor_ids: [P1], principal_id: P2 }),
    );
    expect(ruim.ok).toBe(false);
    const r = await vincularCondutoresAcao(
      V,
      inicial,
      form({ condutor_ids: [P1, P2, P1], principal_id: P2 }),
    );
    expect(r.ok).toBe(true);
    expect(api.vincular).toHaveBeenCalledWith(V, [P1, P2], P2);
    expect(revalidatePath).toHaveBeenCalledWith(`/veiculos/${V}`);
  });

  it('vincular: erro da API vira mensagem (422 pessoa inativa)', async () => {
    api.vincular.mockRejectedValueOnce(new ApiError(422, 'Pessoa inativa não pode ser vinculada.'));
    const r = await vincularCondutoresAcao(V, inicial, form({ condutor_ids: [P1] }));
    expect(r).toEqual({ ok: false, mensagem: 'Pessoa inativa não pode ser vinculada.' });
  });

  it('CRLV: confere arquivo, tipo e validade; manda o SHA-256', async () => {
    const pdf = new Blob(['%PDF simulado'], { type: 'application/pdf' });
    expect((await enviarCrlvAcao(V, inicial, form({ vencimento: '2027-10-31' }))).erros).toEqual({
      arquivo: 'Escolha o arquivo do CRLV.',
    });
    const webp = new Blob(['x'], { type: 'image/webp' });
    expect(
      (await enviarCrlvAcao(V, inicial, form({ arquivo: webp, vencimento: '2027-10-31' }))).erros,
    ).toEqual({ arquivo: 'Use PDF, JPEG ou PNG.' });
    const semData = await enviarCrlvAcao(V, inicial, form({ arquivo: pdf, vencimento: '31/10' }));
    expect(semData.erros?.vencimento).toBeDefined();

    const r = await enviarCrlvAcao(
      V,
      inicial,
      form({ arquivo: pdf, vencimento: '2027-10-31', exercicio: '2026' }),
    );
    expect(r.ok).toBe(true);
    const enviado = api.enviarCrlv.mock.calls[0]![1] as FormData;
    expect(enviado.get('vencimento')).toBe('2027-10-31');
    expect(enviado.get('exercicio')).toBe('2026');
    expect(enviado.get('sha256')).toBe(createHash('sha256').update('%PDF simulado').digest('hex'));
  });

  it('CRLV: gestor de filial não envia nem libera', async () => {
    obterSessao.mockResolvedValue(filial);
    const pdf = new Blob(['x'], { type: 'application/pdf' });
    expect((await enviarCrlvAcao(V, inicial, form({ arquivo: pdf }))).ok).toBe(false);
    expect((await liberarCrlvAcao(V, true, inicial, form({}))).ok).toBe(false);
    expect(api.enviarCrlv).not.toHaveBeenCalled();
    expect(api.liberarCrlv).not.toHaveBeenCalled();
  });

  it('liberar e revogar; sem arquivo a API devolve 422', async () => {
    expect((await liberarCrlvAcao(V, true, inicial, form({}))).mensagem).toBe(
      'CRLV liberado para o condutor.',
    );
    expect((await liberarCrlvAcao(V, false, inicial, form({}))).mensagem).toBe(
      'CRLV revogado para o condutor.',
    );
    api.liberarCrlv.mockRejectedValueOnce(new ApiError(422, 'Envie o CRLV antes de liberar.'));
    expect((await liberarCrlvAcao(V, true, inicial, form({}))).mensagem).toBe(
      'Envie o CRLV antes de liberar.',
    );
  });

  it('intervalo: valida faixa e aceita "10.000"', async () => {
    const r = await salvarIntervaloAcao(V, 'Fiat', 'Uno', inicial, form({ intervalo_km: '500' }));
    expect(r.erros?.intervalo_km).toBe('Mínimo de 1.000 km.');
    const ok = await salvarIntervaloAcao(
      V,
      'Fiat',
      'Uno',
      inicial,
      form({ intervalo_km: '10.000' }),
    );
    expect(ok).toEqual({ ok: true, mensagem: 'Intervalo de Fiat Uno salvo.' });
    expect(api.salvarIntervalo).toHaveBeenCalledWith('Fiat', 'Uno', 10_000);
    obterSessao.mockResolvedValue(null);
    expect((await salvarIntervaloAcao(V, 'Fiat', 'Uno', inicial, form({}))).ok).toBe(false);
  });

  it('erro inesperado sobe', async () => {
    api.liberarCrlv.mockRejectedValueOnce(new Error('bug'));
    await expect(liberarCrlvAcao(V, true, inicial, form({}))).rejects.toThrow('bug');
  });

  it('recusar checklist: permissão, motivo, confirmação e erro da API', async () => {
    const CK = 'c2000000-0000-4000-8000-000000000001';
    obterSessao.mockResolvedValue({ id: 'u3', nome: 'Diretora Simulada', roles: ['diretoria'] });
    expect(await recusarChecklistAcao(V, CK, inicial, form({ motivo: 'Fotos borradas' }))).toEqual({
      ok: false,
      mensagem: 'Seu perfil não pode recusar checklist.',
    });
    obterSessao.mockResolvedValue(filial);
    const curto = await recusarChecklistAcao(V, CK, inicial, form({ motivo: ' ok ' }));
    expect(curto.erros?.motivo).toBe('Escreva o motivo (mínimo de 5 caracteres).');
    const semConfirmar = await recusarChecklistAcao(
      V,
      CK,
      inicial,
      form({ motivo: 'Fotos borradas' }),
    );
    expect(semConfirmar.ok).toBe(false);
    expect(api.recusarChecklist).not.toHaveBeenCalled();
    const ok = await recusarChecklistAcao(
      V,
      CK,
      inicial,
      form({ motivo: ' Fotos borradas ', confirmar: 'sim' }),
    );
    expect(ok.ok).toBe(true);
    expect(api.recusarChecklist).toHaveBeenCalledWith(CK, 'Fotos borradas');
    expect(revalidatePath).toHaveBeenCalledWith(`/veiculos/${V}`);
    api.recusarChecklist.mockRejectedValueOnce(
      new ApiError(403, 'Sem permissão para recusar este checklist.'),
    );
    expect(
      (
        await recusarChecklistAcao(
          V,
          CK,
          inicial,
          form({ motivo: 'Fotos borradas', confirmar: 'sim' }),
        )
      ).mensagem,
    ).toBe('Sem permissão para recusar este checklist.');
  });
});
