import { describe, expect, it } from 'vitest';
import { apiFalsa, falha } from '../__fixtures__/api-falsa';
import { PRECOS_REDE } from './__fixtures__/respostas';
import { carregarPrecosRede, diaBr, precoRedeSchema, recortar } from './tela';

const todas = PRECOS_REDE.map((p) => precoRedeSchema.parse(p));

describe('preços da rede', () => {
  it('schema em camelCase', () => {
    expect(todas[0]).toMatchObject({
      menorPreco: 6.19,
      mediaPreco: 6.393,
      maisBarato: { nome: 'Posto Avenida', origem: 'manual' },
      coletadoEm: '2026-11-28',
    });
    expect(() => precoRedeSchema.parse({ ...PRECOS_REDE[0], produto: 'arla' })).toThrow();
  });

  it('data da coleta sem fuso', () => {
    expect(diaBr('2026-11-28')).toBe('28/11/2026');
  });

  it('recorta por produto e cidade; cidades e última coleta vêm de todas as linhas', () => {
    const tudo = recortar(todas, {});
    expect(tudo.cidades).toEqual(['Cuiabá', 'Sinop']);
    expect(tudo.ultimaColeta).toBe('2026-11-29');
    expect(tudo.linhas).toHaveLength(3);
    expect(recortar(todas, { produto: 'diesel_s10' }).linhas.map((l) => l.cidade)).toEqual([
      'Sinop',
    ]);
    const vazio = recortar(todas, { cidade: 'Cuiabá', produto: 'etanol' });
    expect(vazio.linhas).toEqual([]);
    expect(vazio.temDados).toBe(true);
    expect(recortar(todas, { produto: 'arla', cidade: 'Marte' }).linhas).toHaveLength(3);
    expect(recortar([], {})).toEqual({
      linhas: [],
      cidades: [],
      ultimaColeta: null,
      temDados: false,
    });
  });

  it('carrega da API; erro vira mensagem', async () => {
    const { api, chamadas } = apiFalsa({ 'GET /postos/precos-rede': PRECOS_REDE });
    const r = await carregarPrecosRede(api, { cidade: 'Sinop' });
    expect(chamadas[0]!.caminho).toBe('/postos/precos-rede');
    expect(r.ok && r.linhas).toHaveLength(1);
    const fora = apiFalsa({ 'GET /postos/precos-rede': falha(403, 'Sem painel:ler.') }).api;
    expect(await carregarPrecosRede(fora, {})).toEqual({ ok: false, erro: 'Sem painel:ler.' });
    const ruim = apiFalsa({ 'GET /postos/precos-rede': [{ cidade: 1 }] }).api;
    expect(await carregarPrecosRede(ruim, {})).toEqual({
      ok: false,
      erro: 'Não foi possível carregar os preços da rede.',
    });
  });
});
