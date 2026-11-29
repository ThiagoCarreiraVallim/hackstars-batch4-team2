import { describe, expect, it } from 'vitest';
import { apiFalsa, falha } from '../__fixtures__/api-falsa';
import { MODELO, REGRA_FILIAL, REGRA_GERAL, SUBUNIDADES, TANQUES } from './__fixtures__/respostas';
import { regraSchema } from './api';
import {
  carregarChecklist,
  carregarRegras,
  carregarSubunidades,
  lerAba,
  lerTipo,
  separarRegras,
} from './tela';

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

  it('carrega regras ativas e tanques por marca e modelo', async () => {
    const { api, chamadas } = apiFalsa({
      'GET /regras-abastecimento': [REGRA_GERAL, REGRA_FILIAL],
      'GET /tanques-modelo': TANQUES,
    });
    const r = await carregarRegras(api);
    expect(chamadas.map((c) => c.caminho)).toContain('/regras-abastecimento?ativo=true');
    expect(r.ok && r.tanques.map((t) => t.modelo)).toEqual(['Strada', 'Hilux']);
    expect(r.ok && r.geral?.id).toBe(REGRA_GERAL.id);
  });

  it('erro da API vira mensagem', async () => {
    const { api } = apiFalsa({
      'GET /regras-abastecimento': falha(403, 'Sem permissão.'),
      'GET /tanques-modelo': [],
    });
    expect(await carregarRegras(api)).toEqual({ ok: false, erro: 'Sem permissão.' });
    const { api: quebrada } = apiFalsa({ 'GET /subunidades': [{ id: 1 }] });
    expect(await carregarSubunidades(quebrada, 'regional')).toEqual({
      ok: false,
      erro: 'Não foi possível carregar os dados.',
    });
  });

  it('modelo de checklist: 404 = nenhum modelo; outro erro = falha', async () => {
    expect(await carregarChecklist(apiFalsa({}).api)).toEqual({ ok: true, modelo: null });
    const ok = await carregarChecklist(apiFalsa({ 'GET /checklist-modelos/vigente': MODELO }).api);
    expect(ok.ok && ok.modelo?.nome).toBe('Checklist semanal');
    const fora = apiFalsa({ 'GET /checklist-modelos/vigente': falha(500, 'Caiu.') }).api;
    expect(await carregarChecklist(fora)).toEqual({ ok: false, erro: 'Caiu.' });
  });

  it('subunidades do tipo, por código', async () => {
    const { api, chamadas } = apiFalsa({ 'GET /subunidades': SUBUNIDADES });
    const r = await carregarSubunidades(api, 'centro_custo');
    expect(chamadas[0]!.caminho).toBe('/subunidades?tipo=centro_custo');
    expect(r.ok && r.subunidades.map((s) => s.codigo)).toEqual(['cc_adm', 'cc_srv']);
  });
});
