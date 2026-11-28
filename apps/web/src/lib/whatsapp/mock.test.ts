import { describe, expect, it } from 'vitest';
import { QR_VALIDADE_MS } from './adaptador';
import { AdaptadorMock, MOCK_CONEXAO_MS, qrDemo } from './mock';

describe('AdaptadorMock', () => {
  it('desconectado → aguardando leitura → conectado depois de alguns segundos', async () => {
    let t = 1_000_000;
    const a = new AdaptadorMock('frota-agente', () => t);
    expect((await a.status()).estado).toBe('desconectado');

    const qr = await a.gerarQr();
    expect(qr.imagem).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(new Date(qr.expiraEm).getTime()).toBe(t + QR_VALIDADE_MS);
    expect((await a.status()).estado).toBe('aguardando_leitura');

    t += MOCK_CONEXAO_MS;
    const s = await a.status();
    expect(s).toMatchObject({ modo: 'mock', instancia: 'frota-agente', estado: 'conectado' });
    expect(s.numero).toMatch(/^\+55 66/);
    expect(s.nome).toContain('demo');

    // continua conectado mesmo depois de o QR expirar
    t += QR_VALIDADE_MS * 2;
    expect((await a.status()).estado).toBe('conectado');

    await a.desconectar();
    expect((await a.status()).estado).toBe('desconectado');
  });

  it('QR que expira sem ser lido volta para desconectado', async () => {
    let t = 0;
    const a = new AdaptadorMock('x', () => t);
    await a.gerarQr();
    t += QR_VALIDADE_MS + 1; // pula a janela de leitura
    expect((await a.status()).estado).toBe('desconectado');
  });

  it('compartilhado devolve sempre a mesma instância', () => {
    expect(AdaptadorMock.compartilhado('a')).toBe(AdaptadorMock.compartilhado('b'));
  });

  it('qrDemo é determinístico e tem os três marcadores', () => {
    expect(qrDemo(42)).toBe(qrDemo(42));
    expect(qrDemo(42)).not.toBe(qrDemo(43));
    const svg = Buffer.from(qrDemo(0).split(',')[1]!, 'base64').toString();
    expect(svg).toContain('<svg');
    expect(svg).toContain('<rect x="2" y="2"');
  });
});
