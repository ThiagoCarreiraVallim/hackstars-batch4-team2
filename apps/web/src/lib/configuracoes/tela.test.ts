import { describe, expect, it } from 'vitest';
import { apiFalsa, falha } from '../__fixtures__/api-falsa';
import {
  MODELO,
  REGRA_FILIAL,
  REGRA_GERAL,
  SUBUNIDADES,
  TANQUES,
  TANQUE_VEICULO,
  VERSOES,
} from './__fixtures__/respostas';
import { regraSchema } from './api';
import {
  POR_PAGINA_TANQUES,
  carregarChecklist,
  carregarRegras,
  carregarSubunidades,
  hrefTanques,
  lerAba,
  lerBuscaTanques,
  lerTipo,
  separarRegras,
} from './tela';

const TANQUES_VEICULOS = { itens: [TANQUE_VEICULO], total: 81 };

describe('abas de /configuracoes', () => {
  it('lê aba e tipo da URL com padrão', () => {
    expect(lerAba('checklist')).toBe('checklist');
    expect(lerAba('xpto')).toBe('regras');
    expect(lerTipo('regional')).toBe('regional');
    expect(lerTipo('filial')).toBe('centro_custo');
  });

  it('regras: a geral de maior versão e as específicas', () => {
    const antiga = regraSchema.parse({ ...REGRA_GERAL, id: 'velha', versao: 1 });
    const r = separarRegras([
      antiga,
      regraSchema.parse(REGRA_GERAL),
      regraSchema.parse(REGRA_FILIAL),
    ]);
    expect(r.geral?.versao).toBe(4);
    expect(r.especificas.map((x) => x.escopo)).toEqual(['filial']);
    expect(separarRegras([]).geral).toBeNull();
  });

  it('carrega regras ativas, tanques por modelo e por veículo (paginado)', async () => {
    const { api, chamadas } = apiFalsa({
      'GET /regras-abastecimento': [REGRA_GERAL, REGRA_FILIAL],
      'GET /tanques-modelo': TANQUES,
      'GET /regras-abastecimento/tanques-veiculos': TANQUES_VEICULOS,
    });
    const r = await carregarRegras(api, { busca: ' tst ', pagina: '2' });
    expect(chamadas.map((c) => c.caminho)).toContain('/regras-abastecimento?ativo=true');
    expect(chamadas.map((c) => c.caminho)).toContain(
      `/regras-abastecimento/tanques-veiculos?busca=tst&pagina=2&por_pagina=${POR_PAGINA_TANQUES}`,
    );
    expect(r.ok && r.tanques.map((t) => t.modelo)).toEqual(['Strada', 'Hilux']);
    expect(r.ok && r.geral?.id).toBe(REGRA_GERAL.id);
    expect(r.ok && r.geral?.atualizadoPorNome).toBe('Gestora Teste');
    expect(r.ok && r.tanquesVeiculos).toMatchObject({
      pagina: 2,
      paginas: 3,
      busca: 'tst',
      total: 81,
    });
    expect(r.ok && r.tanquesVeiculos.itens[0]).toMatchObject({
      placa: 'TST1A23',
      capacidadeModeloL: 58,
    });
  });

  it('busca e páginas dos tanques por veículo', () => {
    expect(lerBuscaTanques({ busca: '  ', pagina: '-1' })).toEqual({ busca: undefined, pagina: 1 });
    expect(lerBuscaTanques({ pagina: 'x' }).pagina).toBe(1);
    expect(hrefTanques('abc', 2)).toBe('/configuracoes?busca=abc&pagina=2');
    expect(hrefTanques(undefined, 1)).toBe('/configuracoes');
  });

  it('erro da API vira mensagem', async () => {
    const { api } = apiFalsa({
      'GET /regras-abastecimento': falha(403, 'Sem permissão.'),
      'GET /tanques-modelo': [],
      'GET /regras-abastecimento/tanques-veiculos': TANQUES_VEICULOS,
    });
    expect(await carregarRegras(api)).toEqual({ ok: false, erro: 'Sem permissão.' });
    const { api: quebrada } = apiFalsa({ 'GET /subunidades': [{ id: 1 }] });
    expect(await carregarSubunidades(quebrada, 'regional')).toEqual({
      ok: false,
      erro: 'Não foi possível carregar os dados.',
    });
  });

  it('modelo de checklist para editar e versões: 404 = nenhum modelo; outro erro = falha', async () => {
    expect(await carregarChecklist(apiFalsa({}).api)).toEqual({
      ok: true,
      modelo: null,
      versoes: [],
    });
    const { api, chamadas } = apiFalsa({
      'GET /checklist-modelos/configuracao': MODELO,
      'GET /checklist-modelos/c1-semanal/versoes': VERSOES,
    });
    const ok = await carregarChecklist(api);
    expect(ok.ok && ok.modelo?.nome).toBe('Checklist semanal (C1)');
    expect(ok.ok && ok.versoes.map((v) => v.versao)).toEqual([3]);
    expect(chamadas.map((c) => c.caminho)).toEqual([
      '/checklist-modelos/configuracao',
      '/checklist-modelos/c1-semanal/versoes',
    ]);
    // sem histórico, a edição continua
    const semHistorico = await carregarChecklist(
      apiFalsa({ 'GET /checklist-modelos/configuracao': MODELO }).api,
    );
    expect(semHistorico.ok && semHistorico.versoes).toEqual([]);
    const fora = apiFalsa({ 'GET /checklist-modelos/configuracao': falha(500, 'Caiu.') }).api;
    expect(await carregarChecklist(fora)).toEqual({ ok: false, erro: 'Caiu.' });
  });

  it('subunidades do tipo, por código', async () => {
    const { api, chamadas } = apiFalsa({ 'GET /subunidades': SUBUNIDADES });
    const r = await carregarSubunidades(api, 'centro_custo');
    expect(chamadas[0]!.caminho).toBe('/subunidades?tipo=centro_custo');
    expect(r.ok && r.subunidades.map((s) => s.codigo)).toEqual(['cc_adm', 'cc_srv']);
  });
});
