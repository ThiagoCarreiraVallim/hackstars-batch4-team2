import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QrIlustrativo, modulosQr, sementeDe } from './qr-ilustrativo';

describe('QrIlustrativo', () => {
  it('gera 25×25 módulos com as 3 marcas de canto, igual para a mesma semente', () => {
    const m = modulosQr(42);
    expect(m).toHaveLength(625);
    expect(m.slice(0, 7).every(Boolean)).toBe(true); // borda de cima da marca esquerda
    expect(m[7]).toBe(false); // faixa livre ao lado da marca
    expect(modulosQr(42)).toEqual(m);
    expect(modulosQr(43)).not.toEqual(m);
  });

  it('semente de texto é estável', () => {
    expect(sementeDe('Sorriso')).toBe(sementeDe('Sorriso'));
    expect(sementeDe('Sorriso')).not.toBe(sementeDe('Sinop'));
  });

  it('renderiza como imagem com nome acessível', () => {
    const html = renderToStaticMarkup(
      <QrIlustrativo semente={1} rotulo="QR do pacote" modulo={4} />,
    );
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="QR do pacote"');
    expect(html).toContain('repeat(25, 4px)');
  });
});
