import { describe, expect, it, vi } from 'vitest';
import { ApiError, IndicadoresApi, queryIndicadores } from './api';

const resposta = (corpo: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => corpo }) as Response;

describe('IndicadoresApi', () => {
  it('monta a query em snake_case', () => {
    expect(
      queryIndicadores(
        {
          de: '2026-01',
          ate: '2026-03',
          empresa: ['a', 'b'],
          cidade: 'X',
          filialId: 'f',
          departamento: 'd',
        },
        ['mes', 'categoria'],
      ),
    ).toBe(
      'de=2026-01&ate=2026-03&empresa=a%2Cb&cidade=X&filial_id=f&departamento=d&agrupar=mes%2Ccategoria',
    );
    expect(queryIndicadores({ de: '2026-01', ate: '2026-01' })).toBe('de=2026-01&ate=2026-01');
  });

  it('gastos e bloqueios validados e em camelCase, com token', async () => {
    const http = vi
      .fn()
      .mockResolvedValueOnce(
        resposta({
          linhas: [
            { mes: '2026-01', categoria: 'combustivel', filial_id: 'f1', valor: 10, litros: 2 },
          ],
          origem: { combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' },
        }),
      )
      .mockResolvedValueOnce(
        resposta({
          linhas: [{ regra: 'media_km', regra_rotulo: 'Média', veiculo_id: 'v', quantidade: 3 }],
        }),
      );
    const api = new IndicadoresApi('http://api', async () => 'tok', http);
    const g = await api.gastos({ de: '2026-01', ate: '2026-01' }, ['mes']);
    expect(g.linhas[0]).toMatchObject({
      mes: '2026-01',
      filialId: 'f1',
      empresa: null,
      frota: null,
      quantidade: null,
    });
    expect(http.mock.calls[0]![0]).toBe(
      'http://api/indicadores/gastos?de=2026-01&ate=2026-01&agrupar=mes',
    );
    expect(http.mock.calls[0]![1].headers).toEqual({ authorization: 'Bearer tok' });
    const b = await api.bloqueios({ de: '2026-01', ate: '2026-01' }, ['regra']);
    expect(b.linhas[0]).toMatchObject({
      regra: 'media_km',
      regraRotulo: 'Média',
      veiculoId: 'v',
      quantidade: 3,
    });
  });

  it('empresas e opções', async () => {
    const http = vi
      .fn()
      .mockResolvedValueOnce(
        resposta({
          meses: 12,
          empresas: [
            {
              empresa_id: 'e',
              empresa: 'E',
              veiculos: 1,
              ativos: 1,
              proprios: 1,
              locados: 0,
              condutores: 1,
              abastecimentos: 1,
              bloqueios: 0,
              gasto: 10,
              media_mensal: 1,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        resposta({
          empresas: [{ id: 'e', codigo: 'amazonia', nome: 'E' }],
          filiais: [{ id: 'f', nome: 'F', unidade_prime: 'AMAZ01', cidade: 'C', empresa_id: 'e' }],
          departamentos: [],
        }),
      );
    const api = new IndicadoresApi('http://api', async () => undefined, http);
    expect((await api.empresas('2026-01', '2026-12')).empresas[0]).toMatchObject({
      empresaId: 'e',
      mediaMensal: 1,
    });
    expect((await api.opcoes()).filiais[0]).toMatchObject({
      unidadePrime: 'AMAZ01',
      empresaId: 'e',
    });
    expect(http.mock.calls[1]![1].headers).toEqual({});
  });

  it('erro HTTP vira ApiError; rede fora = 502; resposta fora do contrato falha', async () => {
    const api = (http: typeof fetch) =>
      new IndicadoresApi('http://api', async () => undefined, http);
    await expect(
      api(vi.fn().mockResolvedValue(resposta({ message: 'Proibido' }, 403))).opcoes(),
    ).rejects.toMatchObject({ status: 403, message: 'Proibido' });
    await expect(api(vi.fn().mockResolvedValue(resposta({}, 500))).opcoes()).rejects.toMatchObject({
      message: 'Falha na API (500)',
    });
    await expect(api(vi.fn().mockRejectedValue(new Error('x'))).opcoes()).rejects.toBeInstanceOf(
      ApiError,
    );
    await expect(
      api(vi.fn().mockResolvedValue(resposta({ linhas: [{ valor: 'x' }] }))).bloqueios(
        { de: '2026-01', ate: '2026-01' },
        ['mes'],
      ),
    ).rejects.toThrow();
  });
});
