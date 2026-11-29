import { describe, expect, it, vi } from 'vitest';
import {
  ABASTECIMENTO_JSON,
  CHAMADO_JSON,
  CHECKLIST_JSON,
  CONDUTOR_JSON,
  CRLV_JSON,
  FICHA_JSON,
  SEMANA_JSON,
  VEICULO_GESTAO_JSON,
} from './__fixtures__/respostas';
import { ApiError, VeiculosApi, chavesParaCamel } from './api';

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

function montar(...respostas: Response[]) {
  const http = vi.fn();
  for (const r of respostas) http.mockResolvedValueOnce(r);
  return { http, api: new VeiculosApi('http://api', async () => 'tok', http as never) };
}

describe('chavesParaCamel', () => {
  it('converte recursivo e mantém valores', () => {
    expect(chavesParaCamel({ km_atual: 1, a_b: [{ c_d: null }] })).toEqual({
      kmAtual: 1,
      aB: [{ cD: null }],
    });
  });
});

describe('VeiculosApi', () => {
  it('lista de gestão com filtros na query e resposta em camelCase', async () => {
    const { http, api } = montar(resposta([VEICULO_GESTAO_JSON]));
    const [v] = await api.gestao({ busca: 'polo', situacao: 'ativo' });
    expect(http.mock.calls[0]![0]).toBe('http://api/veiculos/gestao?busca=polo&situacao=ativo');
    expect(v).toMatchObject({ kmAtual: 18240, revisao: { kmAlvo: 20000, estimado: true } });
  });

  it('ficha, condutores e linha do tempo validados com zod', async () => {
    const { api } = montar(
      resposta(FICHA_JSON),
      resposta([CONDUTOR_JSON]),
      resposta([{ em: '2026-11-28T10:00:00Z', tipo: 'chamado', texto: 'Chamado X · Pneu' }]),
    );
    const f = await api.ficha('v1');
    expect(f.crlv.documento?.enviadoEm).toBeInstanceOf(Date);
    expect((await api.condutores('v1'))[0]!.checklists90d).toBe(3);
    expect((await api.linhaDoTempo('v1'))[0]!.em).toBeInstanceOf(Date);
  });

  it('resposta fora do contrato lança (R7)', async () => {
    const { api } = montar(resposta([{ id: 1 }]));
    await expect(api.gestao()).rejects.toThrow();
  });

  it('vincular manda snake_case e principal só se informado', async () => {
    const { http, api } = montar(resposta([CONDUTOR_JSON]), resposta([]));
    await api.vincular('v1', ['p1', 'p2'], 'p2');
    expect(JSON.parse(http.mock.calls[0]![1].body)).toEqual({
      condutor_ids: ['p1', 'p2'],
      principal_id: 'p2',
    });
    expect(http.mock.calls[0]![1].method).toBe('PUT');
    await api.vincular('v1', []);
    expect(JSON.parse(http.mock.calls[1]![1].body)).toEqual({ condutor_ids: [] });
  });

  it('CRLV: multipart sem content-type manual; liberar', async () => {
    const { http, api } = montar(resposta(CRLV_JSON), resposta(CRLV_JSON));
    const form = new FormData();
    form.set('vencimento', '2026-12-31');
    await api.enviarCrlv('v1', form);
    expect(http.mock.calls[0]![1].body).toBe(form);
    expect(http.mock.calls[0]![1].headers['content-type']).toBeUndefined();
    await api.liberarCrlv('v1', true);
    expect(JSON.parse(http.mock.calls[1]![1].body)).toEqual({ liberado: true });
  });

  it('erro da API vira ApiError com a mensagem; rede fora vira 502', async () => {
    const { api } = montar(resposta({ message: 'Envie o CRLV antes de liberar.' }, 422));
    await expect(api.liberarCrlv('v1', true)).rejects.toMatchObject({
      status: 422,
      message: 'Envie o CRLV antes de liberar.',
    });
    const http = vi.fn().mockRejectedValue(new Error('rede'));
    const fora = new VeiculosApi('http://api', async () => undefined, http as never);
    await expect(fora.ficha('v1')).rejects.toBeInstanceOf(ApiError);
    await expect(fora.ficha('v1')).rejects.toMatchObject({ status: 502 });
  });

  it('C2 ausente (404) = lista vazia; placa inexistente = null', async () => {
    const { api } = montar(
      resposta({ message: 'Not Found' }, 404),
      resposta([SEMANA_JSON]),
      resposta({ id: 'v1' }),
      resposta({ message: 'não' }, 404),
    );
    expect(await api.semana()).toEqual([]);
    expect((await api.semana({ veiculoId: 'v1' }))[0]!.status).toBe('entregue');
    expect(await api.idPorPlaca('RQP3E45')).toBe('v1');
    expect(await api.idPorPlaca('ZZZ9Z99')).toBeNull();
  });

  it('#127: nível sem extrato ou sem chamados (diretoria, 403) vê a aba vazia; outro erro sobe', async () => {
    const { api } = montar(
      resposta({ message: 'sem abastecimentos:ler' }, 403),
      resposta({ message: 'sem chamados' }, 403),
      resposta({ message: 'falhou' }, 500),
    );
    expect(await api.abastecimentos('v1')).toEqual([]);
    expect(await api.chamados('v1')).toEqual([]);
    await expect(api.chamados('v1')).rejects.toBeInstanceOf(ApiError);
  });

  it('abas: checklists, abastecimentos, chamados (C5 opcional), departamentos e pessoas', async () => {
    const { http, api } = montar(
      resposta([CHECKLIST_JSON]),
      resposta([ABASTECIMENTO_JSON]),
      resposta([CHAMADO_JSON, { ...CHAMADO_JSON, protocolo: 'CH-0001', evidencias: [{}, {}] }]),
      resposta([{ id: 'd1', codigo: 'servicos', nome: 'Serviços', veiculos: 3 }]),
      resposta([{ id: 'p1', nome: 'Pessoa', ativo: true, cpf: '***' }]),
      resposta({}),
    );
    expect((await api.checklists('v1'))[0]!.fotos).toHaveLength(1);
    expect((await api.abastecimentos('v1'))[0]!.status).toBe('recusado');
    const chamados = await api.chamados('v1');
    expect(chamados[0]).toMatchObject({ protocolo: null, evidencias: null });
    expect(chamados[1]).toMatchObject({ protocolo: 'CH-0001', evidencias: 2 });
    expect(await api.departamentos()).toEqual([{ id: 'd1', nome: 'Serviços' }]);
    expect(await api.pessoasAtivas('f1')).toEqual([{ id: 'p1', nome: 'Pessoa', ativo: true }]);
    expect(http.mock.calls[4]![0]).toContain('/condutores?filial_id=f1&ativo=true');
    await api.salvarIntervalo('Fiat', 'Uno', 7500);
    expect(JSON.parse(http.mock.calls[5]![1].body)).toEqual({
      marca: 'Fiat',
      modelo: 'Uno',
      intervalo_km: 7500,
    });
  });
});
