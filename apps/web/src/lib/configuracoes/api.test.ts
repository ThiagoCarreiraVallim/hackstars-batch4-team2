import { describe, expect, it, vi } from 'vitest';
import {
  MODELO_API,
  MODELO_ID,
  REGRA_API,
  REGRA_ID,
  TANQUE_API,
  VEICULO_ID,
  VERSOES_API,
  fetchFalso,
} from './__fixtures__/respostas';
import { ConfiguracoesApi, ConfiguracoesApiError } from './api';

const criar = (r: Parameters<typeof fetchFalso>[0]) => {
  const f = fetchFalso(r);
  return { ...f, api: new ConfiguracoesApi('http://api', async () => 'tok', f.http) };
};

describe('ConfiguracoesApi', () => {
  it('regras ativas e PATCH em camelCase, com token', async () => {
    const { api, chamadas } = criar({
      'GET /regras-abastecimento': { corpo: [REGRA_API] },
      [`PATCH /regras-abastecimento/${REGRA_ID}`]: { corpo: { ...REGRA_API, versao: 5 } },
    });
    const [r] = await api.regras();
    expect(r).toMatchObject({
      horaInicio: '05:00',
      maxPorDia: 3,
      atualizadoPorNome: 'Gestora Teste',
      atualizadoEm: new Date('2026-11-28T14:01:00.000Z'),
    });
    expect(chamadas[0]).toMatchObject({
      url: '/regras-abastecimento?ativo=true',
      auth: 'Bearer tok',
    });
    const corpo = {
      hora_inicio: '06:00',
      hora_fim: '20:00',
      intervalo_minimo_min: 90,
      max_por_dia: 2,
      faixas_km_l: {},
    };
    expect((await api.atualizarRegra(REGRA_ID, corpo)).versao).toBe(5);
    expect(chamadas[1]).toMatchObject({ metodo: 'PATCH', corpo });
  });

  it('regra sem atualizado_por_nome (API antiga) vira null', async () => {
    const { atualizado_por_nome: _, ...antiga } = REGRA_API;
    const { api } = criar({ 'GET /regras-abastecimento': { corpo: [antiga] } });
    expect((await api.regras())[0]!.atualizadoPorNome).toBeNull();
  });

  it('tanques: lista com busca e paginação, PUT com null', async () => {
    const { api, chamadas } = criar({
      'GET /regras-abastecimento/tanques-veiculos': { corpo: { itens: [TANQUE_API], total: 1 } },
      [`PUT /regras-abastecimento/tanques-veiculos/${VEICULO_ID}`]: { corpo: TANQUE_API },
    });
    const lista = await api.tanquesVeiculos({ busca: 'tst', pagina: 2, porPagina: 40 });
    expect(lista.itens[0]).toMatchObject({ placa: 'TST1A23', capacidadeModeloL: 58 });
    expect(chamadas[0]!.url).toBe(
      '/regras-abastecimento/tanques-veiculos?pagina=2&por_pagina=40&busca=tst',
    );
    await api.tanquesVeiculos({ pagina: 1, porPagina: 40 });
    expect(chamadas[1]!.url).not.toContain('busca');
    await api.definirTanqueVeiculo(VEICULO_ID, null);
    expect(chamadas[2]).toMatchObject({ metodo: 'PUT', corpo: { capacidade_tanque_l: null } });
  });

  it('checklist: configuração, versões e nova versão', async () => {
    const { api, chamadas } = criar({
      'GET /checklist-modelos/configuracao': { corpo: MODELO_API },
      'GET /checklist-modelos/c1-semanal/versoes': { corpo: VERSOES_API },
      [`POST /checklist-modelos/${MODELO_ID}/versoes`]: {
        status: 201,
        corpo: { ...MODELO_API, versao: 4 },
      },
    });
    const m = await api.modeloChecklist();
    expect(m?.perguntas[0]).toMatchObject({ abreChamado: true, categoriaChamado: 'Motor' });
    expect((await api.versoesChecklist('c1-semanal'))[0]!.resumo).toEqual([
      'Foto desligada: Traseira',
    ]);
    const corpo = { versao_base: 3, fotos: [], perguntas: [] };
    expect((await api.novaVersaoChecklist(MODELO_ID, corpo)).versao).toBe(4);
    expect(chamadas[2]).toMatchObject({ metodo: 'POST', corpo });
  });

  it('sem modelo ativo (404) = null; outros erros sobem', async () => {
    const { api } = criar({});
    expect(await api.modeloChecklist()).toBeNull();
    const { api: falha } = criar({
      'GET /checklist-modelos/configuracao': { status: 500, corpo: {} },
    });
    await expect(falha.modeloChecklist()).rejects.toMatchObject({
      status: 500,
      message: 'Falha na API (500)',
    });
  });

  it('400 traz as mensagens; 409 e erros do ZodPipe viram texto', async () => {
    const { api } = criar({
      [`POST /checklist-modelos/${MODELO_ID}/versoes`]: {
        status: 400,
        corpo: { message: 'a b', mensagens: ['Deixe pelo menos uma pergunta ligada.', 7] },
      },
      [`PATCH /regras-abastecimento/${REGRA_ID}`]: {
        status: 400,
        corpo: {
          message: 'Dados inválidos.',
          erros: [{ campo: 'max_por_dia', mensagem: 'Too big' }],
        },
      },
      'GET /regras-abastecimento': { status: 409, corpo: { message: ['x', 'y'] } },
    });
    const e = await api
      .novaVersaoChecklist(MODELO_ID, { versao_base: 1, fotos: [], perguntas: [] })
      .catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ConfiguracoesApiError);
    expect(e).toMatchObject({ status: 400, mensagens: ['Deixe pelo menos uma pergunta ligada.'] });
    await expect(
      api.atualizarRegra(REGRA_ID, {
        hora_inicio: '05:00',
        hora_fim: '21:00',
        intervalo_minimo_min: 1,
        max_por_dia: 99,
        faixas_km_l: {},
      }),
    ).rejects.toMatchObject({ message: 'max_por_dia: Too big' });
    await expect(api.regras()).rejects.toMatchObject({ status: 409, message: 'x; y' });
  });

  it('API fora do ar = 502; resposta fora do formato falha', async () => {
    const http = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const fora = new ConfiguracoesApi('http://api', async () => undefined, http as never);
    await expect(fora.regras()).rejects.toMatchObject({ status: 502 });
    const { api } = criar({ 'GET /regras-abastecimento': { corpo: [{ id: 1 }] } });
    await expect(api.regras()).rejects.toThrow();
  });
});
