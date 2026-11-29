import { afterEach, describe, expect, it, vi } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { AvisosEmprestimoAgente, idEventoEmprestimo, montarAvisos } from './avisos.port';

describe('montarAvisos', () => {
  it('um item por pessoa, id_evento do C1 e papel nos dados; sem celular fica de fora', () => {
    const { itens, semTelefone } = montarAvisos(
      'e1',
      'solicitado',
      [
        { pessoaId: 'p1', papel: 'gestao_frota' },
        { pessoaId: 'p2', papel: 'gestor_origem' },
        { pessoaId: 'p1', papel: 'solicitante' },
        { pessoaId: 'p3', papel: 'condutor' },
      ],
      new Map([
        ['p1', '+5566999990001'],
        ['p2', '+5566999990002'],
      ]),
      { codigo: 'EMP-0001', situacao: 'solicitado', placa: 'TST1A11' },
    );
    expect(itens).toEqual([
      {
        idEvento: 'emprestimo:e1:solicitado:p1',
        tipo: 'emprestimo_atualizado',
        pessoaId: 'p1',
        telefone: '+5566999990001',
        dados: {
          codigo: 'EMP-0001',
          situacao: 'solicitado',
          placa: 'TST1A11',
          papel_destinatario: 'gestao_frota',
        },
      },
      expect.objectContaining({ idEvento: 'emprestimo:e1:solicitado:p2', pessoaId: 'p2' }),
    ]);
    expect(semTelefone).toEqual(['p3']);
    expect(idEventoEmprestimo('e', 'devolvido', 'p')).toBe('emprestimo:e:devolvido:p');
  });
});

describe('AvisosEmprestimoAgente', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sem token: não chama o agente', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    const avisos = new AvisosEmprestimoAgente(configTeste({ AGENTE_NOTIFICACAO_TOKEN: '' }));
    await avisos.enviar([
      {
        idEvento: 'x',
        tipo: 'emprestimo_atualizado',
        pessoaId: 'p',
        telefone: '+5566999990001',
        dados: {},
      },
    ]);
    await avisos.enviar([]);
    expect(http).not.toHaveBeenCalled();
  });

  it('com token: POST /notificacoes; erro do agente sobe para o service', async () => {
    const http = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ aceitos: 1, ignorados: 0 })))
      .mockResolvedValueOnce(new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', http);
    const avisos = new AvisosEmprestimoAgente(
      configTeste({ AGENTE_URL: 'http://agente.teste', AGENTE_NOTIFICACAO_TOKEN: 'tok' }),
    );
    const item = {
      idEvento: 'x',
      tipo: 'emprestimo_atualizado' as const,
      pessoaId: 'p',
      telefone: '+5566999990001',
      dados: {},
    };
    await avisos.enviar([item]);
    expect(http.mock.calls[0]![0]).toBe('http://agente.teste/notificacoes');
    await expect(avisos.enviar([item])).rejects.toThrow('HTTP 500');
  });
});
