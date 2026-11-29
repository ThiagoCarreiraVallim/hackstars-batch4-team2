import { describe, expect, it, vi } from 'vitest';
import {
  EMPRESA_JSON,
  ENVIO_PESSOAS_JSON,
  FILIAL_JSON,
  FROTA_JSON,
  IMPORTACAO_JSON,
  ORCAMENTO_JSON,
  UNIDADE_JSON,
  resultadoPessoas,
} from './__fixtures__/respostas';
import { ApiError, ImportacaoApi, nomeDoArquivo } from './api';

function montar(resposta: Response | Error, token: string | null = 'tok') {
  const http = vi.fn();
  if (resposta instanceof Error) http.mockRejectedValue(resposta);
  else http.mockImplementation(async () => resposta.clone());
  const api = new ImportacaoApi(
    'http://api',
    async () => token ?? undefined,
    http as unknown as typeof fetch,
  );
  return { api, http };
}
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

function multipart(fonte: string) {
  const f = new FormData();
  f.set('arquivo', new File(['x'], 'a.xlsx'), 'a.xlsx');
  f.set('fonte', fonte);
  f.set('aplicar', 'false');
  return f;
}

const envio = (fonte: string, previa: unknown[]) => ({
  ...ENVIO_PESSOAS_JSON,
  importacao: { ...IMPORTACAO_JSON, fonte },
  previa,
});

describe('ImportacaoApi.enviar', () => {
  it('repassa o multipart com o token, sem content-type (o fetch põe o boundary)', async () => {
    const { api, http } = montar(json(ENVIO_PESSOAS_JSON, 201));
    const form = multipart('planilha_pessoas');
    const r = await api.enviar(form);
    expect(r).toEqual(resultadoPessoas);
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/importacoes');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(form);
    expect(init.headers.authorization).toBe('Bearer tok');
    expect(init.headers['content-type']).toBeUndefined();
  });

  it('prévia de cada fonte em camelCase', async () => {
    const orc = await montar(json(envio('planilha_orcamento', [ORCAMENTO_JSON]))).api.enviar(
      multipart('planilha_orcamento'),
    );
    expect(orc.previa).toEqual({
      fonte: 'planilha_orcamento',
      linhas: [expect.objectContaining({ areaNome: 'Serviços', previsto: 1500, realizado: null })],
    });
    const frota = await montar(json(envio('planilha_frota', [FROTA_JSON]))).api.enviar(
      multipart('planilha_frota'),
    );
    expect(frota.previa.linhas[0]).toMatchObject({
      filialTexto: 'Cidade Teste - Serviços',
      condutor: { cnh: '*******9876', cnhValidade: null },
    });
    const semCondutor = await montar(
      json(envio('planilha_frota', [{ ...FROTA_JSON, condutor: null }])),
    ).api.enviar(multipart('planilha_frota'));
    expect(semCondutor.previa.linhas[0]).toMatchObject({ condutor: null });
    const uni = await montar(json(envio('planilha_unidades', [UNIDADE_JSON]))).api.enviar(
      multipart('planilha_unidades'),
    );
    expect(uni.previa).toEqual({ fonte: 'planilha_unidades', linhas: [UNIDADE_JSON] });
  });

  it('a prévia de pessoas não carrega a chave anônima', async () => {
    const corpo = {
      ...ENVIO_PESSOAS_JSON,
      previa: [{ ...ENVIO_PESSOAS_JSON.previa[0], chave_anonima: 'k' }],
    };
    const r = await montar(json(corpo)).api.enviar(multipart('planilha_pessoas'));
    expect(JSON.stringify(r)).not.toContain('chave');
  });

  it('avisos ausentes viram lista vazia; aplicação vem junto', async () => {
    const { avisos: _, ...semAvisos } = ENVIO_PESSOAS_JSON;
    const r = await montar(
      json({
        ...semAvisos,
        aplicada: true,
        aplicacao: { criados: 1, atualizados: 0, avisos: ['x'] },
      }),
    ).api.enviar(multipart('planilha_pessoas'));
    expect(r.avisos).toEqual([]);
    expect(r.aplicacao).toEqual({ criados: 1, atualizados: 0, avisos: ['x'] });
  });

  it('preserva a mensagem da API (503 da chave, 409 do arquivo repetido)', async () => {
    const msg =
      'Importação de pessoas desligada: configure a chave de pseudonimização no servidor.';
    await expect(
      montar(json({ statusCode: 503, message: msg }, 503)).api.enviar(
        multipart('planilha_pessoas'),
      ),
    ).rejects.toMatchObject({ status: 503, message: msg });
    await expect(
      montar(
        json(
          { message: 'Dados inválidos.', erros: [{ campo: 'ano', mensagem: 'obrigatório' }] },
          400,
        ),
      ).api.enviar(multipart('planilha_orcamento')),
    ).rejects.toMatchObject({ message: 'ano: obrigatório' });
    await expect(
      montar(json({ message: ['a', 'b'] }, 422)).api.enviar(multipart('planilha_orcamento')),
    ).rejects.toMatchObject({ message: 'a; b' });
    await expect(
      montar(new Response('x', { status: 500 })).api.enviar(multipart('planilha_frota')),
    ).rejects.toMatchObject({ message: 'Falha na API (500)' });
  });

  it('fonte fora da lista nem chega à API', async () => {
    const { api, http } = montar(json({}));
    await expect(api.enviar(multipart('prime'))).rejects.toThrow();
    expect(http).not.toHaveBeenCalled();
  });

  it('rejeita resposta fora do contrato', async () => {
    const { api } = montar(json({ ...ENVIO_PESSOAS_JSON, previa: [{ aba: 1 }] }));
    await expect(api.enviar(multipart('planilha_pessoas'))).rejects.toThrow();
  });

  it('502 quando a API está fora do ar', async () => {
    const { api } = montar(new Error('ECONNREFUSED'));
    await expect(api.enviar(multipart('planilha_frota'))).rejects.toBeInstanceOf(ApiError);
  });
});

describe('ImportacaoApi: listas e filiais', () => {
  it('lista com fonte e limite', async () => {
    const { api, http } = montar(json([IMPORTACAO_JSON]));
    const r = await api.listar({ fonte: 'prime', limite: 1 });
    expect(r[0]).toMatchObject({ arquivoNome: 'base-ficticia.xlsx', enviadoPor: 'ana.teste' });
    expect(http.mock.calls[0]![0]).toBe('http://api/importacoes?fonte=prime&limite=1');
    await api.listar();
    expect(http.mock.calls[1]![0]).toBe('http://api/importacoes');
  });

  it('empresas e filiais (unidade_prime ausente vira null)', async () => {
    expect(await montar(json([EMPRESA_JSON])).api.empresas()).toEqual([EMPRESA_JSON]);
    const { unidade_prime: _, ...antiga } = FILIAL_JSON;
    const [nova, velha] = await montar(json([FILIAL_JSON, antiga])).api.filiais();
    expect(nova).toMatchObject({ unidadePrime: 'X01 - SERVICOS', empresaId: EMPRESA_JSON.id });
    expect(velha!.unidadePrime).toBeNull();
  });

  it('atualiza cidade e UF com PATCH em JSON', async () => {
    const { api, http } = montar(json({ ...FILIAL_JSON, cidade: 'Nova', uf: 'PA' }));
    const r = await api.atualizarFilial('f 1', { cidade: 'Nova', uf: 'PA' });
    expect(r).toMatchObject({ cidade: 'Nova', uf: 'PA' });
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/filiais/f%201');
    expect(init).toMatchObject({ method: 'PATCH', body: '{"cidade":"Nova","uf":"PA"}' });
    expect(init.headers['content-type']).toBe('application/json');
  });
});

describe('ImportacaoApi.modelo', () => {
  it('devolve bytes, tipo e nome do arquivo', async () => {
    const { api, http } = montar(
      new Response(new Uint8Array([1, 2, 3]), {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="modelo-unidades.csv"',
        },
      }),
    );
    const r = await api.modelo('planilha_unidades');
    expect(http.mock.calls[0]![0]).toBe('http://api/importacoes/modelos/planilha_unidades');
    expect(r).toEqual({
      nomeArquivo: 'modelo-unidades.csv',
      tipo: 'text/csv; charset=utf-8',
      conteudo: new Uint8Array([1, 2, 3]),
    });
  });

  it('sem cabeçalhos usa o padrão; erro traz a mensagem da API', async () => {
    const r = await montar(new Response(new Uint8Array([1]))).api.modelo('planilha_frota');
    expect(r.nomeArquivo).toBe('modelo-planilha_frota');
    expect(r.tipo).toMatch(/^application\/octet-stream|text\/plain/);
    await expect(
      montar(json({ message: 'Sem permissão.' }, 403)).api.modelo('planilha_frota'),
    ).rejects.toMatchObject({ status: 403, message: 'Sem permissão.' });
  });

  it('nomeDoArquivo', () => {
    expect(nomeDoArquivo(null, 'p')).toBe('p');
    expect(nomeDoArquivo("attachment; filename*=UTF-8''modelo%20%C3%A1.xlsx", 'p')).toBe(
      'modelo á.xlsx',
    );
    expect(nomeDoArquivo("attachment; filename*=UTF-8''%E0%A4%A; filename=b.xlsx", 'p')).toBe(
      'b.xlsx',
    );
    expect(nomeDoArquivo('attachment; filename=a.xlsx', 'p')).toBe('a.xlsx');
    expect(nomeDoArquivo('attachment', 'p')).toBe('p');
  });
});
