// HTTP do /mcp com o módulo de verdade e uma ferramenta dublê (sem banco).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { TOKEN_SERVICO, criarAppModulo, tokenPessoa, type AppModulo } from '../__fixtures__/modulo';
import { ferramenta } from './ferramenta';
import { McpModule } from './mcp.module';
import { FERRAMENTAS } from './mcp.service';

const eco = ferramenta({
  nome: 'eco_teste',
  titulo: 'Eco',
  descricao: 'Devolve o que recebeu.',
  entrada: z.object({ filialId: z.uuid().optional() }),
  artefato: 'list',
  escopos: ['painel:ler'],
  async executar(args, { usuario }) {
    return {
      resumo: `ok ${usuario.logtoId}`,
      artefato: {
        kind: 'list',
        title: 'Eco',
        items: [{ id: args.filialId ?? 'nenhuma', title: 'x' }],
        total: 1,
      },
    };
  },
});

describe('McpController (HTTP)', () => {
  let t: AppModulo;
  beforeAll(async () => {
    t = await criarAppModulo(McpModule, [[FERRAMENTAS, [eco]]]);
  });
  afterAll(() => t.fechar());

  const post = (corpo: unknown, auth = tokenPessoa('sub-g', 'gestor_filial')) =>
    t
      .http()
      .post('/mcp')
      .set('Authorization', auth)
      .send(corpo as object);

  it('exige token; o token de serviço sozinho não entra', async () => {
    await t.http().post('/mcp').send({}).expect(401);
    const r = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, TOKEN_SERVICO).expect(403);
    expect(r.body.message).toMatch(/token-delegado/);
  });

  it('tools/list em camelCase do protocolo (fora do SnakeCaseInterceptor)', async () => {
    const r = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' }).expect(200);
    expect(r.body.result.tools[0]).toMatchObject({
      name: 'eco_teste',
      inputSchema: { type: 'object', properties: { filial_id: {} } },
      annotations: { readOnlyHint: true },
    });
    const condutor = await post(
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      tokenPessoa('sub-c', 'condutor'),
    ).expect(200);
    expect(condutor.body.result.tools).toEqual([]);
  });

  it('tools/call com structuredContent e auditoria', async () => {
    const id = '7a000000-0000-4000-8000-000000000001';
    const r = await post({
      jsonrpc: '2.0',
      id: 'x',
      method: 'tools/call',
      params: { name: 'eco_teste', arguments: { filial_id: id } },
    }).expect(200);
    expect(r.body).toEqual({
      jsonrpc: '2.0',
      id: 'x',
      result: {
        content: [{ type: 'text', text: 'ok sub-g' }],
        structuredContent: { kind: 'list', title: 'Eco', items: [{ id, title: 'x' }], total: 1 },
      },
    });
    expect(t.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'agente.ferramenta', atorId: 'sub-g' }),
    );
  });

  it('notificação = 202 sem corpo; GET e DELETE = 405', async () => {
    const r = await post({ jsonrpc: '2.0', method: 'notifications/initialized' }).expect(202);
    expect(r.text).toBe('');
    const get = await t
      .http()
      .get('/mcp')
      .set('Authorization', tokenPessoa('sub-g', 'gestor_filial'))
      .expect(405);
    expect(get.headers.allow).toBe('POST');
    expect(get.body).toMatchObject({ jsonrpc: '2.0', error: { code: -32000 } });
    await t
      .http()
      .delete('/mcp')
      .set('Authorization', tokenPessoa('sub-g', 'gestor_filial'))
      .expect(405);
  });
});
