import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { IDS } from './__fixtures__/emprestimos';
import { EmprestimoApiError } from './api';
import { processarChecklistEmprestimo } from './envio';

const bytes = Buffer.from('foto-sintetica');
const sha = createHash('sha256').update(bytes).digest('hex');

function form(dados: unknown, fotos: Buffer[] = [bytes]) {
  const f = new FormData();
  f.set('dados', typeof dados === 'string' ? dados : JSON.stringify(dados));
  for (const b of fotos)
    f.append('foto', new Blob([new Uint8Array(b)], { type: 'image/jpeg' }), 'f.jpg');
  return f;
}

const dados = {
  etapa: 'saida',
  km: 12_400,
  nivel_combustivel: 'C',
  respostas: [{ item: 'pneus_ok', valor: 'sim' }],
  observacoes: '  ',
  fotos: [
    {
      posicao: 'frente',
      sha256: sha,
      mimetype: 'image/jpeg',
      capturada_em: '2025-11-28T12:00:00Z',
    },
  ],
};

describe('processarChecklistEmprestimo', () => {
  it('confere o SHA-256 e manda a foto em base64 para a API', async () => {
    const api = { checklist: vi.fn().mockResolvedValue({}) };
    expect(await processarChecklistEmprestimo(form(dados), IDS.emp, api)).toEqual({ ok: true });
    expect(api.checklist).toHaveBeenCalledWith(
      IDS.emp,
      expect.objectContaining({
        etapa: 'saida',
        km: 12_400,
        nivelCombustivel: 'C',
        observacoes: null,
        fotos: [
          expect.objectContaining({
            posicao: 'frente',
            base64: bytes.toString('base64'),
            sha256: sha,
          }),
        ],
      }),
    );
  });

  it('recusa envio inválido, foto trocada e foto a mais', async () => {
    const api = { checklist: vi.fn() };
    expect(await processarChecklistEmprestimo(form(dados), 'x', api)).toMatchObject({
      status: 404,
    });
    expect(await processarChecklistEmprestimo(form('{'), IDS.emp, api)).toMatchObject({
      status: 400,
      mensagens: ['Envio inválido.'],
    });
    expect(
      await processarChecklistEmprestimo(form({ ...dados, etapa: 'x' }), IDS.emp, api),
    ).toMatchObject({ status: 400 });
    expect(await processarChecklistEmprestimo(form(dados, []), IDS.emp, api)).toMatchObject({
      mensagens: ['Fotos e dados não batem.'],
    });
    expect(
      await processarChecklistEmprestimo(form(dados, [Buffer.from('outra')]), IDS.emp, api),
    ).toMatchObject({
      mensagens: ['A foto chegou diferente. Tire de novo.'],
    });
    expect(api.checklist).not.toHaveBeenCalled();
  });

  it('erros da API: mensagens em lista; 403 = tarefa de outra pessoa; resto = 502', async () => {
    const api = { checklist: vi.fn() };
    api.checklist.mockRejectedValueOnce(
      new EmprestimoApiError(400, 'x', ['Falta a foto: Frente.']),
    );
    expect(await processarChecklistEmprestimo(form(dados), IDS.emp, api)).toEqual({
      ok: false,
      status: 400,
      mensagens: ['Falta a foto: Frente.'],
    });
    api.checklist.mockRejectedValueOnce(new EmprestimoApiError(409, 'Não está aguardando', []));
    expect(await processarChecklistEmprestimo(form(dados), IDS.emp, api)).toMatchObject({
      mensagens: ['Não está aguardando'],
    });
    api.checklist.mockRejectedValueOnce(new EmprestimoApiError(403, 'x', []));
    expect(await processarChecklistEmprestimo(form(dados), IDS.emp, api)).toMatchObject({
      status: 403,
      mensagens: ['Esta tarefa não é sua ou já foi feita.'],
    });
    api.checklist.mockRejectedValueOnce(new Error('rede'));
    expect(await processarChecklistEmprestimo(form(dados), IDS.emp, api)).toMatchObject({
      status: 502,
    });
  });
});
