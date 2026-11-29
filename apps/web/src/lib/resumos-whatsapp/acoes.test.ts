import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type ResumosWhatsapp } from './api';

const alterar = vi.fn();
vi.mock('./cliente', () => ({ resumosDaSessao: () => ({ alterar }) }));

const { alterarResumoAcao } = await import('./acoes');

const resumos = (ativo: boolean): ResumosWhatsapp => ({
  whatsapp: { telefone: true, consentimento: true },
  assinaturas: [
    {
      tipo: 'semanal_filial',
      titulo: 'Resumo semanal da filial',
      descricao: 'x',
      ativo,
      agenda: 'Toda segunda às 08:00',
      disponivel: true,
      ultimoEnvioEm: null,
    },
  ],
});

describe('alterarResumoAcao', () => {
  beforeEach(() => alterar.mockReset());

  it('liga e desliga pela API e devolve o novo estado', async () => {
    alterar.mockResolvedValueOnce(resumos(true));
    expect(await alterarResumoAcao('semanal_filial', true)).toEqual({
      ok: true,
      mensagem: 'Resumo semanal da filial: ligado.',
      resumos: resumos(true),
    });
    expect(alterar).toHaveBeenCalledWith('semanal_filial', true);
    alterar.mockResolvedValueOnce({ ...resumos(false), assinaturas: [] });
    expect(await alterarResumoAcao('diario_bloqueios', false)).toMatchObject({
      ok: true,
      mensagem: 'Resumo: desligado.',
    });
  });

  it('recusa pedido inválido sem chamar a API', async () => {
    expect(await alterarResumoAcao('outro', true)).toEqual({
      ok: false,
      mensagem: 'Pedido inválido.',
    });
    expect(await alterarResumoAcao('semanal_filial', 'sim')).toMatchObject({ ok: false });
    expect(alterar).not.toHaveBeenCalled();
  });

  it('erro da API vira mensagem; outro erro sobe', async () => {
    alterar.mockRejectedValueOnce(
      new ApiError(403, 'Esse resumo não está disponível para o seu perfil.'),
    );
    expect(await alterarResumoAcao('mensal_diretoria', true)).toEqual({
      ok: false,
      mensagem: 'Esse resumo não está disponível para o seu perfil.',
    });
    alterar.mockRejectedValueOnce(new Error('bug'));
    await expect(alterarResumoAcao('semanal_filial', true)).rejects.toThrow('bug');
  });
});
