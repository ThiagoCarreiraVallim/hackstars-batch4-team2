import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AGORA, CONDUTOR, DIRETORIA, FROTA, GESTOR } from '../__fixtures__/mcp';
import type { AuditoriaService } from '../core/auditoria.service';
import { criarFerramentas, type ServicosFerramentas } from './ferramentas/catalogo';
import { ferramenta, type Ferramenta } from './ferramenta';
import { McpService, PROTOCOLOS } from './mcp.service';

const contar = ferramenta({
  nome: 'contar',
  titulo: 'Contar',
  descricao: 'Conta.',
  entrada: z.object({ filialId: z.uuid().optional(), quantos: z.number().int().default(1) }),
  artefato: 'metric',
  escopos: ['painel:ler'],
  async executar(args) {
    if (args.quantos === 404) throw new NotFoundException('Não achei.');
    if (args.quantos === 500) throw new Error('segredo do banco');
    return {
      resumo: `Contei ${args.quantos}.`,
      artefato: { kind: 'metric', title: 'Contagem', value: args.quantos, unit: 'quantidade' },
    };
  },
});

const torta = ferramenta({
  nome: 'torta',
  titulo: 'Torta',
  descricao: 'Artefato inválido.',
  entrada: z.object({}),
  artefato: 'metric',
  escopos: ['painel:ler'],
  async executar() {
    return {
      resumo: 'x'.repeat(700),
      artefato: { kind: 'metric', title: 'x', value: 1.5, unit: 'centavos' },
    };
  },
});

const so_frota = ferramenta({
  nome: 'so_frota',
  titulo: 'Só frota',
  descricao: 'Exige veiculos:editar.',
  entrada: z.object({}),
  artefato: 'list',
  escopos: ['veiculos:editar'],
  async executar() {
    return { resumo: 'ok', artefato: { kind: 'list', title: 'x', items: [] } };
  },
});

function montar(ferramentas: Ferramenta[] = [contar, torta, so_frota]) {
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const mcp = new McpService(ferramentas, auditoria as unknown as AuditoriaService);
  return { mcp, auditoria };
}

const rpc = (method: string, params?: Record<string, unknown>, id: number | string = 1) => ({
  jsonrpc: '2.0',
  id,
  method,
  ...(params ? { params } : {}),
});

describe('McpService', () => {
  it('recusa nome de ferramenta repetido', () => {
    expect(() => montar([contar, contar])).toThrow('Ferramenta MCP repetida: contar');
  });

  it('initialize: devolve a versão pedida (se aceita) e a capacidade tools', async () => {
    const { mcp } = montar();
    const r = await mcp.responder(rpc('initialize', { protocolVersion: '2025-03-26' }), GESTOR);
    expect(r).toMatchObject({
      id: 1,
      result: {
        protocolVersion: '2025-03-26',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'frota-mcp' },
      },
    });
    const outra = await mcp.responder(rpc('initialize', { protocolVersion: '1999-01-01' }), GESTOR);
    expect(outra).toMatchObject({ result: { protocolVersion: PROTOCOLOS[0] } });
  });

  it('ping, notificação (sem id), método desconhecido e envelope inválido', async () => {
    const { mcp } = montar();
    expect(await mcp.responder(rpc('ping', undefined, 'a'), GESTOR)).toEqual({
      jsonrpc: '2.0',
      id: 'a',
      result: {},
    });
    expect(
      await mcp.responder({ jsonrpc: '2.0', method: 'notifications/initialized' }, GESTOR),
    ).toBeNull();
    expect(await mcp.responder(rpc('resources/list'), GESTOR)).toMatchObject({
      error: { code: -32601 },
    });
    expect(await mcp.responder({ id: 7, method: 'ping' }, GESTOR)).toEqual({
      jsonrpc: '2.0',
      id: 7,
      error: { code: -32600, message: 'Requisição inválida.' },
    });
    expect(await mcp.responder([rpc('ping')], GESTOR)).toMatchObject({
      id: null,
      error: { code: -32600 },
    });
  });

  it('tools/list: só o que o perfil pode, com inputSchema e readOnlyHint', async () => {
    const { mcp } = montar();
    const r = (await mcp.responder(rpc('tools/list'), GESTOR)) as {
      result: { tools: Record<string, unknown>[] };
    };
    expect(r.result.tools.map((t) => t.name)).toEqual(['contar', 'torta']);
    expect(r.result.tools[0]).toMatchObject({
      title: 'Contar',
      description: 'Conta.',
      inputSchema: { type: 'object', properties: { filial_id: {}, quantos: {} } },
      annotations: { readOnlyHint: true, destructiveHint: false },
      _meta: { 'frota/artefato': 'metric' },
    });
    expect(mcp.listar(FROTA).tools.map((t) => t.name)).toContain('so_frota');
    expect(mcp.listar(CONDUTOR).tools).toEqual([]);
  });

  it('tools/list do catálogo real por papel: condutor, gestor de filial, gestão de frota e diretoria', () => {
    const { mcp } = montar(criarFerramentas({} as ServicosFerramentas));
    const nomes = (u: typeof GESTOR) => mcp.listar(u).tools.map((t) => t.name);
    expect(nomes(CONDUTOR)).toEqual([]);
    expect(nomes(GESTOR)).toHaveLength(15);
    expect(nomes(GESTOR)).not.toContain('ranking_filiais');
    expect(nomes(FROTA)).toHaveLength(17);
    expect(nomes(DIRETORIA)).toContain('ranking_filiais');
    expect(nomes(DIRETORIA)).not.toContain('checklists_semana');
  });

  it('tools/call: texto curto + artefato no structuredContent; audita sem o resultado', async () => {
    const { mcp, auditoria } = montar();
    const r = await mcp.responder(
      rpc('tools/call', { name: 'contar', arguments: { quantos: 3 } }),
      GESTOR,
    );
    expect(r).toEqual({
      jsonrpc: '2.0',
      id: 1,
      result: {
        content: [{ type: 'text', text: 'Contei 3.' }],
        structuredContent: { kind: 'metric', title: 'Contagem', value: 3, unit: 'quantidade' },
      },
    });
    expect(auditoria.registrar).toHaveBeenCalledWith({
      atorId: 'sub-gestor_filial',
      acao: 'agente.ferramenta',
      entidade: 'ferramenta',
      entidadeId: 'contar',
      dados: {
        ferramenta: 'contar',
        argumentos: { quantos: 3 },
        duracaoMs: expect.any(Number),
        ok: true,
        delegado: true,
      },
    });
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain('Contei');
  });

  it('tools/call: ferramenta fora do perfil ou desconhecida = erro de protocolo, sem auditar', async () => {
    const { mcp, auditoria } = montar();
    expect(await mcp.responder(rpc('tools/call', { name: 'so_frota' }), GESTOR)).toMatchObject({
      error: { code: -32602, message: 'Ferramenta desconhecida: so_frota' },
    });
    expect(await mcp.responder(rpc('tools/call', { arguments: {} }), GESTOR)).toMatchObject({
      error: { code: -32602 },
    });
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('tools/call: argumento inválido, 404 do service e falha interna voltam como isError', async () => {
    const { mcp, auditoria } = montar();
    const invalido = await mcp.chamar('contar', { filial_id: 'x' }, GESTOR, AGORA);
    expect(invalido).toMatchObject({ isError: true });
    expect(invalido!.content[0]!.text).toMatch(/^\[INVALID_INPUT\] filial_id: /);
    const naoAchou = await mcp.chamar('contar', { quantos: 404 }, GESTOR, AGORA);
    expect(naoAchou!.content[0]!.text).toMatch(/^\[NOT_FOUND\] Não achei\./);
    const interno = await mcp.chamar('contar', { quantos: 500 }, GESTOR, AGORA);
    expect(interno!.content[0]!.text).toMatch(/^\[INTERNAL\] Falha ao consultar\./);
    expect(interno!.content[0]!.text).not.toContain('segredo');
    expect(auditoria.registrar.mock.calls.map((c) => c[0].dados.erro)).toEqual([
      'INVALID_INPUT',
      'NOT_FOUND',
      'INTERNAL',
    ]);
  });

  it('artefato fora do schema não sai; o resumo é cortado em 600', async () => {
    const { mcp } = montar();
    const r = await mcp.chamar('torta', {}, GESTOR, AGORA);
    expect(r!.structuredContent).toBeUndefined();
    expect(r!.content[0]!.text.length).toBe(600);
  });

  it('60 chamadas por minuto por usuário', async () => {
    const { mcp, auditoria } = montar();
    for (let i = 0; i < 60; i++) {
      expect((await mcp.chamar('contar', {}, GESTOR, AGORA))!.isError).toBeUndefined();
    }
    const r = await mcp.chamar('contar', {}, GESTOR, AGORA);
    expect(r!.content[0]!.text).toMatch(/^\[RATE_LIMITED\]/);
    expect(auditoria.registrar.mock.calls.at(-1)![0].dados).toMatchObject({
      ok: false,
      erro: 'RATE_LIMITED',
    });
    // outra pessoa não é afetada; um minuto depois, volta
    expect((await mcp.chamar('contar', {}, FROTA, AGORA))!.isError).toBeUndefined();
    const depois = new Date(AGORA.getTime() + 60_001);
    expect((await mcp.chamar('contar', {}, GESTOR, depois))!.isError).toBeUndefined();
  });

  it('argumentos grandes não vão inteiros ao audit_log; falha da auditoria não derruba', async () => {
    const { mcp, auditoria } = montar();
    auditoria.registrar.mockRejectedValueOnce(new Error('banco fora'));
    const r = await mcp.chamar('contar', { lixo: 'x'.repeat(3000) }, GESTOR, AGORA);
    expect(r!.isError).toBeUndefined();
    expect(auditoria.registrar.mock.calls[0]![0].dados.argumentos).toEqual({
      cortado: true,
      tamanho: expect.any(Number),
    });
  });

  it('consultar (dashboards): artefato validado, sem limite e sem agente.ferramenta', async () => {
    const { mcp, auditoria } = montar();
    expect(mcp.ferramenta('contar', GESTOR)?.nome).toBe('contar');
    expect(mcp.ferramenta('so_frota', GESTOR)).toBeNull();
    for (let i = 0; i < 61; i++) await mcp.consultar('contar', { quantos: 2 }, GESTOR, AGORA);
    expect(await mcp.consultar('contar', { quantos: 3 }, GESTOR, AGORA)).toEqual({
      ok: true,
      artefato: { kind: 'metric', title: 'Contagem', value: 3, unit: 'quantidade' },
    });
    expect(auditoria.registrar).not.toHaveBeenCalled();
    expect(await mcp.consultar('so_frota', {}, GESTOR, AGORA)).toMatchObject({
      ok: false,
      categoria: 'UNAUTHORIZED',
    });
    expect(await mcp.consultar('contar', { quantos: 404 }, GESTOR, AGORA)).toEqual({
      ok: false,
      categoria: 'NOT_FOUND',
      mensagem: 'Não achei.',
    });
    expect(await mcp.consultar('contar', { quantos: 'x' }, GESTOR, AGORA)).toMatchObject({
      ok: false,
      categoria: 'INVALID_INPUT',
    });
    expect(await mcp.consultar('torta', {}, GESTOR, AGORA)).toEqual({
      ok: false,
      categoria: 'INTERNAL',
      mensagem: 'Resultado inválido.',
    });
  });

  it('exceção inesperada no tools/call vira erro interno do JSON-RPC', async () => {
    const { mcp } = montar();
    vi.spyOn(mcp, 'chamar').mockRejectedValueOnce(new Error('x'));
    expect(await mcp.responder(rpc('tools/call', { name: 'contar' }), GESTOR)).toMatchObject({
      error: { code: -32603, message: 'Erro interno.' },
    });
  });
});
