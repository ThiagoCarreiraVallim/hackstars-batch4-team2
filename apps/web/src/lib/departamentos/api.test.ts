import { describe, expect, it, vi } from 'vitest';
import { DepartamentoApiError, DepartamentosApi } from './api';

const D1 = {
  id: '7a000000-0000-4000-8000-0000000000d1',
  codigo: 'servicos',
  nome: 'Serviços',
  ativo: true,
  pessoas: 1,
  veiculos: 2,
};

function api(resposta: unknown, status = 200) {
  const http = vi.fn();
  http.mockImplementation(async () => new Response(JSON.stringify(resposta), { status }));
  return { http, api: new DepartamentosApi('http://api', async () => 'tok', http as never) };
}

describe('DepartamentosApi', () => {
  it('lista (com incluir_inativos) e valida a resposta', async () => {
    const { http, api: a } = api([D1]);
    expect(await a.listar({ incluirInativos: true })).toEqual([D1]);
    expect(http.mock.calls[0]![0]).toBe('http://api/departamentos?incluir_inativos=1');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
    const { api: ruim } = api([{ id: 1 }]);
    await expect(ruim.listar()).rejects.toThrow();
  });

  it('cria e atualiza com corpo JSON', async () => {
    const { http, api: a } = api(D1);
    await a.criar('Serviços');
    expect(http.mock.calls[0]![1]).toMatchObject({ method: 'POST', body: '{"nome":"Serviços"}' });
    await a.atualizar(D1.id, { ativo: false, confirmar: true });
    expect(http.mock.calls[1]![0]).toBe(`http://api/departamentos/${D1.id}`);
    expect(http.mock.calls[1]![1].method).toBe('PATCH');
  });

  it('409 em uso traz pessoas e veículos; outros erros só a mensagem', async () => {
    const { api: a } = api(
      { codigo: 'departamento_em_uso', pessoas: 2, veiculos: 3, message: 'em uso' },
      409,
    );
    const erro = await a.atualizar(D1.id, { ativo: false }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(DepartamentoApiError);
    expect(erro).toMatchObject({ status: 409, message: 'em uso', emUso: { pessoas: 2 } });
    const { api: b } = api({ message: ['a', 'b'] }, 400);
    await expect(b.criar('x')).rejects.toMatchObject({ message: 'a; b', emUso: null });
    const { api: c } = api({}, 500);
    await expect(c.criar('x')).rejects.toMatchObject({ message: 'Falha na API (500)' });
  });

  it('API fora do ar = 502', async () => {
    const http = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const a = new DepartamentosApi('http://api', async () => undefined, http as never);
    await expect(a.listar()).rejects.toMatchObject({ status: 502 });
    expect(http).toHaveBeenCalledTimes(1);
  });

  it('gestores, setores e /me/escopo em camelCase', async () => {
    const { api: g } = api([
      {
        usuario_id: 'u1',
        logto_id: 'sub-g',
        nome: null,
        filial: { id: 'f1', nome: 'Sinop' },
        departamentos: [{ id: D1.id, nome: 'Serviços', ativo: true }],
      },
    ]);
    expect((await g.gestoresFilial())[0]).toMatchObject({ usuarioId: 'u1', logtoId: 'sub-g' });

    const { http, api: s } = api([{ id: D1.id, nome: 'Serviços', ativo: true }]);
    await s.setores('sub g');
    expect(http.mock.calls[0]![0]).toBe('http://api/usuarios/sub%20g/departamentos');
    await s.definirSetores('sub-g', [D1.id]);
    expect(http.mock.calls[1]![1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ departamento_ids: [D1.id] }),
    });

    const { api: m } = api({
      empresa_ids: null,
      filial_ids: ['f1'],
      departamento_ids: null,
      filiais: [{ id: 'f1', nome: 'Sinop' }],
      departamentos: [],
    });
    expect(await m.meuEscopo()).toMatchObject({ empresaIds: null, filialIds: ['f1'] });
  });
});
