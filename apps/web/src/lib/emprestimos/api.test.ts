import { describe, expect, it, vi } from 'vitest';
import {
  DETALHE_JSON,
  EMPRESTIMO_JSON,
  IDS,
  TAREFA_JSON,
  VEICULOS_JSON,
} from './__fixtures__/emprestimos';
import { EmprestimoApiError, EmprestimosApi, mensagensDoErro } from './api';

function api(resposta: unknown, status = 200) {
  const http = vi.fn(async () => new Response(JSON.stringify(resposta), { status }));
  return { http, api: new EmprestimosApi('http://api', async () => 'tok', http as never) };
}

const chamada = (http: ReturnType<typeof vi.fn>, i = 0) =>
  http.mock.calls[i] as unknown as [string, RequestInit & { headers: Record<string, string> }];

describe('EmprestimosApi', () => {
  it('lista em camelCase, com token', async () => {
    const { http, api: a } = api([EMPRESTIMO_JSON]);
    const [e] = await a.listar();
    expect(e).toMatchObject({
      codigo: 'EMP-0001',
      departamentoOrigem: { nome: 'Comercial' },
      acoesPermitidas: ['autorizar', 'recusar', 'cancelar'],
      criadoEm: expect.any(Date),
    });
    expect(chamada(http)[0]).toBe('http://api/emprestimos');
    expect(chamada(http)[1].headers.authorization).toBe('Bearer tok');
    const { api: ruim } = api([{ id: 1 }]);
    await expect(ruim.listar()).rejects.toThrow();
  });

  it('detalhe junta o empréstimo, os lados, a diferença e o histórico', async () => {
    const { api: a } = api(DETALHE_JSON);
    const d = await a.detalhe(IDS.emp);
    expect(d.saida).toMatchObject({ km: 12_400, nivelCombustivel: 'C', por: 'João Lima' });
    expect(d.diferenca).toEqual({
      kmRodados: 398,
      combustivel: 'C → 1/2',
      problemasNovos: ['Pneus em bom estado?'],
    });
    expect(d.historico[0]!.ocorridoEm).toBeInstanceOf(Date);
    const { api: b } = api({ ...DETALHE_JSON, diferenca: null });
    expect((await b.detalhe(IDS.emp)).diferenca).toBeNull();
  });

  it('disponíveis, equipe e tarefas com os filtros na URL', async () => {
    const { http, api: a } = api(VEICULOS_JSON);
    expect(await a.disponiveis(IDS.servicos)).toHaveLength(3);
    expect(chamada(http)[0]).toBe(
      `http://api/emprestimos/veiculos-disponiveis?para_departamento_id=${IDS.servicos}`,
    );
    await a.disponiveis();
    expect(chamada(http, 1)[0]).toBe('http://api/emprestimos/veiculos-disponiveis');
    const eq = api([{ id: IDS.carlos, nome: 'Carlos Dias' }]);
    await eq.api.equipe(IDS.servicos, IDS.sinop);
    expect(chamada(eq.http)[0]).toBe(
      `http://api/emprestimos/equipe?departamento_id=${IDS.servicos}&filial_id=${IDS.sinop}`,
    );
    await eq.api.equipe(IDS.servicos);
    expect(chamada(eq.http, 1)[0]).not.toContain('filial_id');
    const t = api([TAREFA_JSON]);
    expect((await t.api.tarefas())[0]).toMatchObject({ emprestimoId: IDS.emp, kmMinimo: 12_345 });
  });

  it('gravações mandam o corpo em snake_case', async () => {
    const { http, api: a } = api(EMPRESTIMO_JSON);
    await a.pedir({
      veiculoId: IDS.strada,
      paraDepartamentoId: IDS.servicos,
      condutorId: IDS.carlos,
      dias: 3,
      motivo: 'x',
    });
    expect(JSON.parse(String(chamada(http)[1].body))).toEqual({
      veiculo_id: IDS.strada,
      para_departamento_id: IDS.servicos,
      condutor_id: IDS.carlos,
      dias: 3,
      motivo: 'x',
    });
    await a.autorizar(IDS.emp, false, 'revisão');
    expect(chamada(http, 1)[0]).toBe(`http://api/emprestimos/${IDS.emp}/autorizacao`);
    expect(JSON.parse(String(chamada(http, 1)[1].body))).toEqual({
      aprovado: false,
      motivo: 'revisão',
    });
    await a.autorizar(IDS.emp, true);
    expect(JSON.parse(String(chamada(http, 2)[1].body))).toEqual({ aprovado: true });
    await a.designar(IDS.emp, 'saida', IDS.joao);
    expect(JSON.parse(String(chamada(http, 3)[1].body))).toEqual({
      etapa: 'saida',
      executor_id: IDS.joao,
    });
    await a.cancelar(IDS.emp);
    expect(chamada(http, 4)).toEqual([
      `http://api/emprestimos/${IDS.emp}/cancelar`,
      expect.objectContaining({ method: 'POST', body: undefined }),
    ]);
    await a.checklist(IDS.emp, {
      etapa: 'saida',
      km: 12_400,
      nivelCombustivel: 'C',
      respostas: [{ item: 'pneus_ok', valor: 'sim' }],
      observacoes: null,
      fotos: [
        {
          posicao: 'frente',
          base64: 'AA==',
          mimetype: 'image/jpeg',
          sha256: 'a'.repeat(64),
          capturadaEm: new Date('2025-11-28T12:00:00Z'),
        },
      ],
    });
    expect(JSON.parse(String(chamada(http, 5)[1].body))).toMatchObject({
      nivel_combustivel: 'C',
      fotos: [{ posicao: 'frente', capturada_em: '2025-11-28T12:00:00.000Z', latitude: null }],
    });
  });

  it('erros trazem a lista de mensagens; sem rede = 502', async () => {
    const { api: a } = api({ message: 'x', mensagens: ['Informe o motivo.'] }, 400);
    await expect(a.listar()).rejects.toMatchObject({
      status: 400,
      mensagens: ['Informe o motivo.'],
    });
    const fora = new EmprestimosApi('http://api', async () => undefined, (async () => {
      throw new Error('rede');
    }) as never);
    const erro = await fora.listar().catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(EmprestimoApiError);
    expect(erro).toMatchObject({ status: 502 });
  });
});

describe('mensagensDoErro', () => {
  it('mensagens, erros do zod, message em lista ou texto', () => {
    expect(mensagensDoErro({ mensagens: ['a'] }, 400)).toEqual(['a']);
    expect(mensagensDoErro({ erros: [{ mensagem: 'b' }, { mensagem: 'b' }, {}] }, 400)).toEqual([
      'b',
      'Dado inválido.',
    ]);
    expect(mensagensDoErro({ message: ['c', 'd'] }, 400)).toEqual(['c', 'd']);
    expect(mensagensDoErro({ message: 'e' }, 403)).toEqual(['e']);
    expect(mensagensDoErro(null, 500)).toEqual(['Falha na API (500)']);
  });
});
