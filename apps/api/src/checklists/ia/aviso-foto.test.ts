import { describe, expect, it, vi } from 'vitest';
import { AvisoFoto, idEventoFotoReprovada, type AvisoFotoReprovada } from './aviso-foto';

const AVISO: AvisoFotoReprovada = {
  idEvento: idEventoFotoReprovada('ck-1', ['f-2', 'f-1']),
  pessoaId: 'p-1',
  telefone: '+5500999990000',
  dados: { placa: 'ABC1D23', checklist_id: 'ck-1', posicoes: ['traseira'], motivo: 'x' },
};

describe('AvisoFoto', () => {
  it('id_evento determinístico, com as fotos ordenadas', () => {
    expect(AVISO.idEvento).toBe('checklist_foto_reprovada:ck-1:f-1,f-2');
  });

  it('POST /notificacoes no formato do C1, com o token no header', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"aceitos":1,"ignorados":0}'));
    const aviso = new AvisoFoto({ url: 'http://agente:8000', token: 'tok', fetch, log: vi.fn() });
    expect(await aviso.avisar(AVISO)).toBe('enviado');
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('http://agente:8000/notificacoes');
    expect(init.headers).toMatchObject({ 'x-notificacao-token': 'tok' });
    expect(JSON.parse(init.body)).toEqual({
      itens: [
        {
          id_evento: 'checklist_foto_reprovada:ck-1:f-1,f-2',
          tipo: 'checklist_foto_reprovada',
          pessoa_id: 'p-1',
          telefone: '+5500999990000',
          dados: { placa: 'ABC1D23', checklist_id: 'ck-1', posicoes: ['traseira'], motivo: 'x' },
        },
      ],
    });
  });

  it('sem token só loga; erro do agente não lança e o log não leva telefone', async () => {
    const log = vi.fn();
    const fetch = vi.fn();
    expect(await new AvisoFoto({ url: 'http://a', fetch, log }).avisar(AVISO)).toBe('sem_token');
    expect(fetch).not.toHaveBeenCalled();

    const recusa = vi.fn().mockResolvedValue(new Response('', { status: 500 }));
    expect(
      await new AvisoFoto({ url: 'http://a', token: 't', fetch: recusa, log }).avisar(AVISO),
    ).toBe('falhou');
    const rede = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    expect(
      await new AvisoFoto({ url: 'http://a', token: 't', fetch: rede, log }).avisar(AVISO),
    ).toBe('falhou');
    expect(log).toHaveBeenCalledTimes(3);
    expect(log.mock.calls.flat().join(' ')).not.toContain('99999');
  });

  it('log padrão é o Logger do Nest', async () => {
    const aviso = new AvisoFoto({ url: 'http://a' });
    expect(await aviso.avisar(AVISO)).toBe('sem_token');
  });
});
