import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StatusWhatsapp } from '@/lib/whatsapp/adaptador';
import { WhatsappConexao, segundosRestantes } from './whatsapp-conexao';

const base: StatusWhatsapp = {
  modo: 'mock',
  instancia: 'frota-agente',
  estado: 'desconectado',
  numero: null,
  nome: null,
};
const qr = { imagem: 'data:image/png;base64,AAA', expiraEm: new Date(40_000).toISOString() };

describe('WhatsappConexao', () => {
  it('desconectado: botão Gerar QR code e instruções', () => {
    const html = renderToStaticMarkup(<WhatsappConexao inicial={base} />);
    expect(html).toContain('Desconectado');
    expect(html).toContain('Gerar QR code');
    expect(html).toContain('Aparelhos conectados');
    expect(html).toContain('Conectar aparelho');
    expect(html).toContain('modo demonstração (mock)');
  });

  it('aguardando: mostra o QR, a contagem e o cancelar', () => {
    const html = renderToStaticMarkup(
      <WhatsappConexao
        inicial={{ ...base, estado: 'aguardando_leitura' }}
        qrInicial={qr}
        agora={() => 10_000}
      />,
    );
    expect(html).toContain('src="data:image/png;base64,AAA"');
    expect(html).toContain('30 s');
    expect(html).toContain('Gerar novo QR code');
    expect(html).toContain('Cancelar e desconectar');
  });

  it('QR expirado pede um novo', () => {
    const html = renderToStaticMarkup(
      <WhatsappConexao
        inicial={{ ...base, estado: 'aguardando_leitura' }}
        qrInicial={qr}
        agora={() => 50_000}
      />,
    );
    expect(html).toContain('O QR code expirou');
    expect(html).not.toContain('<img');
  });

  it('conectado: número, nome e Desconectar', () => {
    const html = renderToStaticMarkup(
      <WhatsappConexao
        inicial={{
          ...base,
          modo: 'evolution',
          estado: 'conectado',
          numero: '+55 66 99876-0360',
          nome: 'Frota 360',
        }}
      />,
    );
    expect(html).toContain('Conectado');
    expect(html).toContain('+55 66 99876-0360');
    expect(html).toContain('Frota 360');
    expect(html).toContain('Desconectar');
    expect(html).toContain('modo Evolution API');
  });

  it('erro inicial aparece como alerta', () => {
    const html = renderToStaticMarkup(
      <WhatsappConexao inicial={null} erroInicial="Evolution fora do ar" />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('Evolution fora do ar');
  });

  it('segundosRestantes', () => {
    expect(segundosRestantes(null, 0)).toBe(0);
    expect(segundosRestantes(qr, 39_100)).toBe(1);
    expect(segundosRestantes(qr, 99_000)).toBe(0);
  });
});
