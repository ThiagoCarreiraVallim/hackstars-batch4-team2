import { describe, expect, it, vi } from 'vitest';
import { ApiError, ChamadosApi, queryChamados } from './api';
import { SHA_FOTO, chamadoApi } from './__fixtures__/chamado';

function montar(resposta: Response | Error, token: string | null = 'tok') {
  const http = vi.fn();
  // clone: o corpo de uma Response só pode ser lido uma vez
  if (resposta instanceof Error) http.mockRejectedValue(resposta);
  else http.mockImplementation(async () => resposta.clone());
  const api = new ChamadosApi(
    'http://api',
    async () => token ?? undefined,
    http as unknown as typeof fetch,
  );
  return { api, http };
}
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

describe('queryChamados', () => {
  it('monta a query em snake_case só com o que veio', () => {
    expect(queryChamados({})).toBe('');
    expect(
      queryChamados({
        etapa: 'resolvido',
        atrasado: false,
        filialId: 'f1',
        departamentoId: 'd1',
        desde: new Date('2026-10-29T00:00:00.000Z'),
        responsavel: 'Borracharia',
        veiculoId: 'v1',
        abertoPor: 'p1',
        status: 'aberto',
        atendimentoId: 'a1',
        limite: 21,
        offset: 0,
      }),
    ).toBe(
      'etapa=resolvido&atrasado=false&responsavel=Borracharia&filial_id=f1&departamento_id=d1' +
        '&desde=2026-10-29T00%3A00%3A00.000Z&veiculo_id=v1&aberto_por=p1&status=aberto' +
        '&atendimento_id=a1&limite=21&offset=0',
    );
  });
});

describe('ChamadosApi', () => {
  it('lista com query, envia o token e converte para camelCase', async () => {
    const { api, http } = montar(json([chamadoApi()]));
    const [c] = await api.listar({ etapa: 'novo', atrasado: true });
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/chamados?etapa=novo&atrasado=true');
    expect(init.headers.authorization).toBe('Bearer tok');
    expect(c).toMatchObject({
      protocolo: 'OS-20261126-0007',
      etapa: 'novo',
      categoriaNome: 'Pneu',
      prazoDias: 3,
      prazoEm: '2026-11-29T12:00:00.000Z',
      abertoEm: '2026-11-26T12:00:00.000Z',
      autor: { pessoaId: '55555555-5555-4555-8555-555555555555', nome: 'Fulano Teste' },
      evidencias: [{ tamanhoBytes: 1234, criadoEm: '2026-11-26T12:00:05.000Z', sha256: SHA_FOTO }],
      historico: [{ atorNome: 'Fulano Teste', deEtapa: null, paraEtapa: 'novo' }],
    });
    expect(c).not.toHaveProperty('aberto_em');
  });
  it('lista sem query e sem token (sessão simulada)', async () => {
    const { api, http } = montar(json([]), null);
    await api.listar();
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/chamados');
    expect(init.headers.authorization).toBeUndefined();
  });
  it('busca um chamado e as categorias', async () => {
    const { api, http } = montar(json(chamadoApi({ autor: null })));
    expect((await api.buscar('c 1')).autor).toBeNull();
    expect(http.mock.calls[0]![0]).toBe('http://api/chamados/c%201');

    const cat = montar(
      json([
        { id: 'k', nome: 'Pneu', prazo_dias: 3, prioridade: 'media', evidencia_obrigatoria: true },
      ]),
    );
    expect(await cat.api.categorias()).toEqual([
      { id: 'k', nome: 'Pneu', prazoDias: 3, prioridade: 'media', evidenciaObrigatoria: true },
    ]);
    expect(cat.http.mock.calls[0]![0]).toBe('http://api/chamados/categorias');
  });
  it('atualiza com PATCH e corpo em JSON', async () => {
    const { api, http } = montar(
      json(chamadoApi({ etapa: 'em_tratamento', status: 'em_andamento' })),
    );
    const c = await api.atualizar('c1', { status: 'em_tratamento', responsavel: 'Borracharia' });
    expect(c.etapa).toBe('em_tratamento');
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/chamados/c1');
    expect(init).toMatchObject({
      method: 'PATCH',
      body: '{"status":"em_tratamento","responsavel":"Borracharia"}',
    });
    expect(init.headers['content-type']).toBe('application/json');
  });
  it('não manda etapa fora do kanban no PATCH', async () => {
    const { api, http } = montar(json({}));
    await expect(api.atualizar('c1', { status: 'cancelado' as never })).rejects.toMatchObject({
      status: 400,
    });
    expect(http).not.toHaveBeenCalled();
  });
  it('lê filiais e departamentos para o filtro', async () => {
    const f = montar(
      json([
        {
          id: 'f1',
          empresa_id: 'e',
          nome: 'Filial Teste',
          cidade: 'Cidade',
          uf: 'MT',
          veiculos: 3,
        },
      ]),
    );
    expect(await f.api.filiais()).toEqual([
      { id: 'f1', nome: 'Filial Teste', cidade: 'Cidade', uf: 'MT' },
    ]);
    expect(f.http.mock.calls[0]![0]).toBe('http://api/filiais');
    const d = montar(json([{ id: 'd1', codigo: 'agro', nome: 'Agro', veiculos: 2 }]));
    expect(await d.api.departamentos()).toEqual([{ id: 'd1', codigo: 'agro', nome: 'Agro' }]);
    expect(d.http.mock.calls[0]![0]).toBe('http://api/departamentos');
  });
  it('baixa o arquivo da evidência com o content-type', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const { api, http } = montar(
      new Response(bytes, {
        status: 200,
        headers: {
          'content-type': 'image/jpeg',
          'content-disposition': 'inline; filename="a.jpg"',
        },
      }),
    );
    const arq = await api.arquivoEvidencia('c1', 'e1');
    expect(http.mock.calls[0]![0]).toBe('http://api/chamados/c1/evidencias/e1/arquivo');
    expect(new Uint8Array(arq.bytes)).toEqual(bytes);
    expect(arq.contentType).toBe('image/jpeg');
    expect(arq.contentDisposition).toBe('inline; filename="a.jpg"');

    const semTipo = montar(new Response(new Uint8Array([9])));
    semTipo.http.mockImplementation(async () => {
      const r = new Response(new Uint8Array([9]));
      r.headers.delete('content-type');
      return r;
    });
    expect((await semTipo.api.arquivoEvidencia('c1', 'e1')).contentType).toBe(
      'application/octet-stream',
    );
  });
  it('propaga a mensagem de erro da API (422, 409)', async () => {
    const r422 = montar(
      json({ statusCode: 422, message: 'Escolha o responsável antes de tratar.' }, 422),
    );
    await expect(r422.api.atualizar('c1', { status: 'em_tratamento' })).rejects.toMatchObject({
      status: 422,
      message: 'Escolha o responsável antes de tratar.',
    });
    const r409 = montar(
      json({ message: ['O chamado está novo e não pode ir para resolvido.'] }, 409),
    );
    await expect(r409.api.atualizar('c1', { status: 'resolvido' })).rejects.toMatchObject({
      status: 409,
      message: 'O chamado está novo e não pode ir para resolvido.',
    });
  });
  it('erro sem corpo e API fora do ar', async () => {
    await expect(
      montar(new Response('boom', { status: 500 })).api.buscar('x'),
    ).rejects.toMatchObject({
      status: 500,
      message: 'Falha na API (500)',
    });
    await expect(montar(new Error('ECONNREFUSED')).api.listar()).rejects.toBeInstanceOf(ApiError);
    await expect(
      montar(new Error('ECONNREFUSED')).api.arquivoEvidencia('c', 'e'),
    ).rejects.toMatchObject({ status: 502 });
  });
  it('rejeita resposta fora do contrato (R7)', async () => {
    await expect(montar(json([{ id: 1 }])).api.listar()).rejects.toThrow();
    await expect(
      montar(json(chamadoApi({ etapa: 'arquivado' }))).api.buscar('c1'),
    ).rejects.toThrow();
    await expect(
      montar(
        json(chamadoApi({ evidencias: [{ ...chamadoApi().evidencias[0], sha256: 'curto' }] })),
      ).api.buscar('c1'),
    ).rejects.toThrow();
    await expect(montar(json(chamadoApi({ canal: 'email' }))).api.buscar('c1')).rejects.toThrow();
  });
});
