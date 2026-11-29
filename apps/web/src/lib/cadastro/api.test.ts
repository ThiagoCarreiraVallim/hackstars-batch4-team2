import { describe, expect, it, vi } from 'vitest';
import { ApiError, CadastroApi } from './api';

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

function montar(...respostas: (Response | Error)[]) {
  const http = vi.fn(async () => {
    const r = respostas.shift()!;
    if (r instanceof Error) throw r;
    return r;
  });
  return { http, api: new CadastroApi('http://api', async () => 'tok', http as never) };
}
const chamada = (http: ReturnType<typeof vi.fn>, i = 0) =>
  http.mock.calls[i] as unknown as [string, RequestInit];

const pessoa = {
  id: 'p1',
  nome: 'João',
  cargo: null,
  papel: 'condutor',
  nivel: 'Operação',
  filial_id: 'f1',
  filial: 'Sinop',
  setor_id: null,
  setor: null,
  celulares: ['(65) •••••-0001'],
  cnh_validade: '03/2028',
  cnh_vencida: false,
  sem_celular: false,
  situacao: 'ativo',
  tem_acesso: false,
};
const veiculo = {
  id: 'v1',
  placa: 'ABC1D23',
  marca: 'Fiat',
  modelo: 'Mobi',
  tipo: null,
  combustivel: 'flex',
  capacidade_tanque_l: 47,
  filial_id: 'f1',
  filial: 'Sinop',
  setor_id: null,
  setor: null,
  frota: 'propria',
  contrato: 'proprio',
  km_atual: 10,
  condutor_id: null,
  condutor: null,
  cota_litros_mes: 200,
  crlv_disponivel: true,
  crlv_validade: '12/2027',
  situacao: 'ativo',
};

describe('CadastroApi', () => {
  it('resumo e lista de pessoas em camelCase, com token e filtros', async () => {
    const { http, api } = montar(
      json({
        condutores_total: 3,
        ativos: 2,
        inativos: 1,
        ativos_sem_celular: 1,
        ativos_sem_celular_pct: 50,
        ativos_cnh_vencida: 0,
        unidades: 1,
        atualizado_em: null,
      }),
      json({
        itens: [pessoa],
        total: 1,
        pagina: 2,
        por_pagina: 25,
        pendencias: { sem_celular: 0, cnh_vencida: 0, com_pendencia: 0 },
      }),
    );
    expect((await api.resumo()).ativosSemCelularPct).toBe(50);
    const lista = await api.pessoas({ busca: 'jo', pendencia: 'sem_celular', pagina: 2 });
    expect(lista.itens[0]).toMatchObject({
      filialId: 'f1',
      cnhValidade: '03/2028',
      temAcesso: false,
    });
    expect(chamada(http, 1)[0]).toBe(
      'http://api/cadastro/pessoas?busca=jo&pendencia=sem_celular&pagina=2&por_pagina=25',
    );
    expect((chamada(http)[1].headers as Record<string, string>).authorization).toBe('Bearer tok');
  });

  it('cria e corrige pessoa e veículo', async () => {
    const { http, api } = montar(
      json({ pessoa_id: 'p9', nome: 'Rita', senha_temporaria: '123456', telefones: [] }, 201),
      json(pessoa),
      json(veiculo, 201),
      json({ itens: [veiculo], total: 1, pagina: 1, por_pagina: 25 }),
      json(veiculo),
    );
    expect(await api.criarPessoa({ nome: 'Rita' })).toMatchObject({ senhaTemporaria: '123456' });
    expect((await api.corrigirPessoa('p1', { cargo: 'X' })).nome).toBe('João');
    expect(chamada(http, 1)[1].method).toBe('PATCH');
    expect((await api.criarVeiculo({})).crlvValidade).toBe('12/2027');
    expect((await api.veiculos()).total).toBe(1);
    expect((await api.corrigirVeiculo('v1', {})).kmAtual).toBe(10);
  });

  it('opções, registro e placa', async () => {
    const { http, api } = montar(
      json([{ id: 'f1', nome: 'Sinop', cidade: 'x' }]),
      json([{ id: 's1', nome: 'Serviços', filial_id: null }]),
      json([
        { id: 'd1', codigo: 'pecas', nome: 'Peças', ativo: true, pessoas: 0, veiculos: 0 },
        { id: 'd2', codigo: 'antigo', nome: 'Antigo', ativo: false, pessoas: 0, veiculos: 0 },
      ]),
      json([{ id: 'v1', placa: 'ABC1D23', filial_id: 'f1' }]),
      json([{ id: 'c1', nome: 'João', filial_id: 'f1' }]),
      json([{ ocorrido_em: '2026-11-29T12:00:00Z', texto: 'Veículo ABC1D23 cadastrado por Ana' }]),
      json({ id: 'v1' }),
    );
    expect(await api.filiais()).toEqual([{ id: 'f1', nome: 'Sinop' }]);
    expect(await api.setores()).toEqual([{ id: 's1', nome: 'Serviços', filialId: null }]);
    expect(await api.setoresGestor()).toEqual([{ id: 'd1', nome: 'Peças' }]);
    expect((await api.veiculosOpcoes())[0]!.placa).toBe('ABC1D23');
    expect((await api.condutoresOpcoes())[0]!.filialId).toBe('f1');
    expect((await api.registro())[0]!.texto).toContain('ABC1D23');
    expect(await api.idPorPlaca('ABC1D23')).toBe('v1');
    expect(chamada(http, 1)[0]).toBe('http://api/subunidades?tipo=centro_custo&ativo=true');
    expect(chamada(http, 2)[0]).toBe('http://api/departamentos');
  });

  it('erros viram ApiError com a mensagem da API', async () => {
    const { api } = montar(
      json({ message: 'Dados inválidos.', erros: [{ mensagem: 'Informe o nome.' }] }, 400),
      new Error('rede'),
      json({ message: 'O CRLV deste veículo ainda não foi enviado.' }, 404),
      new Response('%PDF', { status: 200, headers: { 'content-type': 'application/pdf' } }),
    );
    await expect(api.criarPessoa({})).rejects.toMatchObject({
      status: 400,
      message: 'Informe o nome.',
    });
    await expect(api.resumo()).rejects.toBeInstanceOf(ApiError);
    await expect(api.crlv('v1')).rejects.toMatchObject({ status: 404 });
    expect((await api.crlv('v1')).headers.get('content-type')).toBe('application/pdf');
  });
});
