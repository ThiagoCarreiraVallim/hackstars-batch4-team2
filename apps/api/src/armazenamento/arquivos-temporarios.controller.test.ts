import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAppTeste, type AppTeste } from '../__fixtures__/app';
import { ArquivosTemporariosService } from './arquivos-temporarios';

describe('GET /arquivos/temporarios', () => {
  let t: AppTeste;
  let arquivos: ArquivosTemporariosService;

  beforeAll(async () => {
    t = await criarAppTeste();
    arquivos = t.app.get(ArquivosTemporariosService);
  });
  afterAll(async () => {
    await t.app.close();
  });

  const caminho = (url: string) => {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  };

  it('baixa sem token com o link assinado, com nome e tipo', async () => {
    const r = await arquivos.publicar({
      dono: 'u1',
      conteudo: Buffer.from('%PDF-teste'),
      mimetype: 'application/pdf',
      nome: 'relatorio.pdf',
    });
    const resp = await request(t.app.getHttpServer()).get(caminho(r.url));
    expect(resp.status).toBe(200);
    expect(resp.headers['content-type']).toContain('application/pdf');
    expect(resp.headers['content-disposition']).toBe('attachment; filename="relatorio.pdf"');
    expect(resp.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.from(resp.body as Buffer).toString()).toBe('%PDF-teste');
  });

  it('assinatura errada = 403; arquivo que sumiu = 404; sem parâmetros = 400', async () => {
    const r = await arquivos.publicar({
      dono: 'u1',
      conteudo: Buffer.from('x'),
      mimetype: 'image/png',
      nome: 'g.png',
    });
    const servidor = t.app.getHttpServer();
    const adulterado = caminho(r.url).replace(/assinatura=[^&]+/, 'assinatura=abc');
    expect((await request(servidor).get(adulterado)).status).toBe(403);
    t.armazenamento.objetos.delete(r.chave);
    expect((await request(servidor).get(caminho(r.url))).status).toBe(404);
    expect((await request(servidor).get('/arquivos/temporarios')).status).toBe(400);
  });
});
