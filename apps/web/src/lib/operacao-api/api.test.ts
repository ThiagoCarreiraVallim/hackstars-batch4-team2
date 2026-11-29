import { describe, expect, it, vi } from 'vitest';
import { ApiError, OperacaoApi } from './api';
import { PESSOA_ID, VEICULO_ID, fichaApi, ordemApi } from './__fixtures__/respostas';

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

function montar(resposta: Response | Error) {
  const http = vi.fn();
  if (resposta instanceof Error) http.mockRejectedValue(resposta);
  else http.mockImplementation(async () => resposta.clone());
  const api = new OperacaoApi('http://api', async () => 'tok', http as unknown as typeof fetch);
  return { api, http };
}

describe('OperacaoApi', () => {
  it('lista OS com o token e converte para camelCase', async () => {
    const { api, http } = montar(
      json([ordemApi(), ordemApi({ criado_por_nome: null, criado_por: 'servico' })]),
    );
    const [a, b] = await api.ordensServico();
    expect(http.mock.calls[0]![0]).toBe('http://api/ordens-servico?limite=200');
    expect(http.mock.calls[0]![1].headers.authorization).toBe('Bearer tok');
    expect(a).toMatchObject({
      codigo: 'OS-20261128-0003',
      veiculoId: VEICULO_ID,
      valorPrevisto: 350,
      prazo: '2026-12-01',
      criadoPor: 'Fulano Teste',
    });
    expect(b!.criadoPor).toBe('Sistema');
    const semNome = await montar(json([ordemApi({ criado_por_nome: null })])).api.ordensServico();
    expect(semNome[0]!.criadoPor).toBe('Gestão de frota');
  });

  it('cria OS com corpo JSON', async () => {
    const { api, http } = montar(json(ordemApi(), 201));
    const corpo = {
      tipo: 'manutencao' as const,
      prioridade: 'alta' as const,
      titulo: 'Pneu',
      veiculo_id: VEICULO_ID,
      descricao: null,
      prestador: null,
      km: null,
      valor_previsto: null,
      prazo: null,
    };
    await api.criarOrdemServico(corpo);
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe('http://api/ordens-servico');
    expect(init.method).toBe('POST');
    expect(init.headers['content-type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual(corpo);
  });

  it('veículo pela placa: 404 vira null; outro erro sobe', async () => {
    const { api, http } = montar(json({ id: VEICULO_ID, placa: 'TST1A23', modelo: 'X' }));
    expect(await api.veiculoPorPlaca('TST1A23')).toEqual({ id: VEICULO_ID, placa: 'TST1A23' });
    expect(http.mock.calls[0]![0]).toBe('http://api/veiculos/placa/TST1A23');
    expect(
      await montar(json({ message: 'Veículo não encontrado.' }, 404)).api.veiculoPorPlaca('X'),
    ).toBeNull();
    await expect(montar(json({}, 500)).api.veiculoPorPlaca('X')).rejects.toBeInstanceOf(ApiError);
  });

  it('ficha da pessoa: revelar vai na query; converte posse e documentos', async () => {
    const { api, http } = montar(json(fichaApi()));
    const f = await api.fichaPessoa(PESSOA_ID);
    expect(http.mock.calls[0]![0]).toBe(`http://api/pessoas/${PESSOA_ID}`);
    expect(f).toMatchObject({
      cnhValidade: '2030-08-15',
      alertaCnh: { situacao: 'em_dia' },
      posseAtual: { veiculoId: VEICULO_ID, placa: 'TST1A23' },
      dadosVisiveis: false,
      cadastroBloqueado: false,
    });
    await api.fichaPessoa(PESSOA_ID, true);
    expect(http.mock.calls[1]![0]).toBe(`http://api/pessoas/${PESSOA_ID}?revelar=true`);
    const semPosse = await montar(json(fichaApi({ posse_atual: null }))).api.fichaPessoa(PESSOA_ID);
    expect(semPosse.posseAtual).toBeNull();
  });

  it('filiais da área', async () => {
    const { api } = montar(json([{ id: 'f1', nome: 'Filial Teste', cidade: 'Sinop' }]));
    expect(await api.filiais()).toEqual([{ id: 'f1', nome: 'Filial Teste' }]);
  });

  it('erros: mensagem da API, rede fora e resposta fora do contrato', async () => {
    await expect(
      montar(json({ message: 'Seu perfil não tem a permissão.' }, 403)).api.filiais(),
    ).rejects.toMatchObject({ status: 403, message: 'Seu perfil não tem a permissão.' });
    await expect(montar(json({}, 500)).api.filiais()).rejects.toMatchObject({
      message: 'Falha na API (500)',
    });
    await expect(montar(new TypeError('fetch failed')).api.filiais()).rejects.toMatchObject({
      status: 502,
    });
    await expect(montar(json([{ id: 1 }])).api.filiais()).rejects.toThrow();
  });
});
