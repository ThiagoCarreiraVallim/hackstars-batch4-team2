import { describe, expect, it, vi } from 'vitest';
import {
  abastecimentoJson,
  chamadoJson,
  CONDUTOR_ID,
  crlvJson,
  semanaJson,
  VEICULO_ID,
  veiculoJson,
} from './__fixtures__/campo';
import { ApiError, criarCampoApi, crlvSchema, veiculoSchema } from './api';

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status });
}

function api(...respostas: Response[]) {
  const http = vi.fn();
  for (const r of respostas) http.mockResolvedValueOnce(r);
  return { http, api: criarCampoApi(async () => 'tok', { API_URL: 'http://api/' }, http as never) };
}

describe('CampoApi', () => {
  it('manda o token e converte snake_case em camelCase', async () => {
    const { http, api: a } = api(resposta({ condutor_id: CONDUTOR_ID, filial_id: null }));
    expect(await a.me()).toEqual({ condutorId: CONDUTOR_ID, filialId: null, nome: null });
    expect(http.mock.calls[0]![0]).toBe('http://api/me');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
  });

  it('monta a query sem campos vazios', async () => {
    const { http, api: a } = api(resposta([abastecimentoJson(1)]));
    const [ab] = await a.abastecimentos({ veiculo_id: VEICULO_ID, status: 'aprovado', desde: '' });
    expect(ab!.produtoPrime).toBe('ETANOL COMUM');
    expect(http.mock.calls[0]![0]).toBe(
      `http://api/abastecimentos?veiculo_id=${VEICULO_ID}&status=aprovado`,
    );
  });

  it('C2, regra e cota devolvem null no 404', async () => {
    const { api: a } = api(resposta({}, 404), resposta({}, 404), resposta({}, 404));
    expect(await a.semana(VEICULO_ID)).toBeNull();
    expect(await a.regraVigente(VEICULO_ID)).toBeNull();
    expect(await a.cotaPessoa(CONDUTOR_ID)).toBeNull();
  });

  it('lê a semana do C2 com datas', async () => {
    const { api: a } = api(resposta([semanaJson('vence_24h')]));
    const [s] = (await a.semana(VEICULO_ID))!;
    expect(s!.status).toBe('vence_24h');
    expect(s!.prazo).toBeInstanceOf(Date);
    expect(s!.usuarios).toHaveLength(2);
  });

  it('erro da API vira ApiError com a mensagem; falha de rede vira 502', async () => {
    const { api: a } = api(resposta({ message: ['a', 'b'] }, 400));
    await expect(a.chamados(CONDUTOR_ID)).rejects.toMatchObject({ status: 400, message: 'a; b' });
    const http = vi.fn().mockRejectedValue(new Error('rede'));
    const b = criarCampoApi(async () => undefined, {}, http as never);
    await expect(b.veiculo(VEICULO_ID)).rejects.toBeInstanceOf(ApiError);
    expect(http.mock.calls[0]![1].headers.authorization).toBeUndefined();
  });

  it('cria chamado com JSON e a chave de idempotência', async () => {
    const { http, api: a } = api(resposta(chamadoJson(1, { protocolo: 'CH-1' })));
    const c = await a.criarChamado({ x: 1 }, 'chave-1');
    expect(c.protocolo).toBe('CH-1');
    expect(c.evidencias).toBe(1);
    const init = http.mock.calls[0]![1];
    expect(init.method).toBe('POST');
    expect(init.headers['idempotency-key']).toBe('chave-1');
    expect(init.headers['content-type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ x: 1 });
  });

  it('lê as outras rotas pelos schemas', async () => {
    const { http, api: a } = api(
      resposta({ id: CONDUTOR_ID, nome: 'Ana', cnh_validade: '2026-01-01' }),
      resposta([veiculoJson]),
      resposta([{ id: 'c', realizado_em: '2025-11-20T10:00:00Z', revisao: 'aprovado' }]),
      resposta([{ id: 'p', nome: 'Posto', precos: [] }]),
      resposta(crlvJson()),
      resposta([{ id: 'r', descricao: 'R', realizada: false }]),
      resposta([{ id: 't', telefone: '+5565999990001' }]),
      resposta({ cota_litros_mes: 100, consumido_litros: 40 }),
    );
    expect((await a.condutor(CONDUTOR_ID)).cnhValidade).toBe('2026-01-01');
    expect((await a.veiculosDoCondutor(CONDUTOR_ID))[0]!.prime?.saldoContratado).toBe(1000);
    expect((await a.checklists(VEICULO_ID, 2))[0]!.km).toBeNull();
    expect((await a.postos({ cidade: 'X', produto: 'etanol', limite: 3 }))[0]!.precos).toEqual([]);
    expect((await a.crlv(VEICULO_ID))!.liberado).toBe(true);
    expect((await a.revisoes(VEICULO_ID))[0]!.kmPrevisto).toBeNull();
    expect((await a.telefones(CONDUTOR_ID))[0]!.principal).toBe(false);
    expect((await a.cotaPessoa(CONDUTOR_ID))!.cotaLitrosMes).toBe(100);
    expect(http.mock.calls[3]![0]).toBe('http://api/postos?cidade=X&produto=etanol&limite=3');
  });

  it('passagem: posse aberta, vinculados, peguei/devolvi com chave e passar', async () => {
    const posse = {
      id: 'p1',
      veiculo_id: VEICULO_ID,
      condutor_id: CONDUTOR_ID,
      condutor_nome: 'Fulano Teste',
      inicio: '2026-11-27T11:00:00.000Z',
      km_inicio: null,
      fim: null,
    };
    const vinculado = {
      pessoa_id: 'c2',
      nome: 'Ciclano Teste',
      principal: false,
      cargo: null,
      departamento: null,
      telefones: ['(66) •••••-0002'],
      cnh_validade: '2026-12-10',
      cnh_situacao: 'vence_30d',
      checklists90d: 0,
      abastecimentos90d: 0,
    };
    const { http, api: a } = api(
      resposta([posse]),
      resposta([]),
      resposta([vinculado]),
      resposta({}, 201),
      resposta({}),
    );
    expect(await a.posseAberta(VEICULO_ID)).toMatchObject({
      condutorId: CONDUTOR_ID,
      condutorNome: 'Fulano Teste',
      kmInicio: null,
    });
    expect(http.mock.calls[0]![0]).toBe(
      `http://api/posses?veiculo_id=${VEICULO_ID}&abertas=true&limite=1`,
    );
    expect(await a.posseAberta(VEICULO_ID)).toBeNull();
    expect(await a.condutoresDoVeiculo(VEICULO_ID)).toEqual([
      {
        pessoaId: 'c2',
        nome: 'Ciclano Teste',
        principal: false,
        cnhValidade: '2026-12-10',
        cnhSituacao: 'vence_30d',
      },
    ]);
    await a.registrarUtilizacao(
      {
        veiculo_id: VEICULO_ID,
        condutor_id: CONDUTOR_ID,
        tipo: 'retorno',
        km: 10,
        combustivel: 'C',
        origem: 'web',
      },
      'chave-1',
    );
    expect(http.mock.calls[3]![1].headers['idempotency-key']).toBe('chave-1');
    expect(http.mock.calls[3]![0]).toBe('http://api/utilizacoes');
    await a.passarVeiculo({ veiculo_id: VEICULO_ID, para_condutor_id: 'c2', km: 11 });
    expect(http.mock.calls[4]![0]).toBe('http://api/posses/passagem');
    expect(JSON.parse(http.mock.calls[4]![1].body)).toEqual({
      veiculo_id: VEICULO_ID,
      para_condutor_id: 'c2',
      km: 11,
    });
  });
});

describe('schemas', () => {
  it('veículo sem Prime e CRLV sem arquivo', () => {
    expect(veiculoSchema.parse({ ...veiculoJson, prime: null }).prime).toBeNull();
    expect(crlvSchema.parse(crlvJson({ sha256: null, exercicio: null }))).toMatchObject({
      sha256: null,
      exercicio: null,
      liberado: true,
    });
  });
});
