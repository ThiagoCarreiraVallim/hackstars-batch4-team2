import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  TAMANHO_MAXIMO,
  comprimir,
  dimensoes,
  hex,
  lerGeo,
  prepararFoto,
  sha256Hex,
  suportaCameraAoVivo,
} from './camera';

describe('dimensoes', () => {
  it('lado maior até 1600 px, mantendo a proporção', () => {
    expect(dimensoes(4000, 3000)).toEqual({ largura: 1600, altura: 1200 });
    expect(dimensoes(1080, 1920)).toEqual({ largura: 900, altura: 1600 });
    expect(dimensoes(800, 600)).toEqual({ largura: 800, altura: 600 });
  });
});

describe('sha256', () => {
  it('igual ao do servidor (node:crypto)', async () => {
    const blob = new Blob(['foto simulada'], { type: 'image/jpeg' });
    const esperado = createHash('sha256').update('foto simulada').digest('hex');
    expect(await sha256Hex(blob)).toBe(esperado);
    expect(hex(new Uint8Array([0, 15, 255]).buffer)).toBe('000fff');
  });
});

function canvasFalso(tamanhos: number[]) {
  const drawImage = vi.fn();
  const qualidades: number[] = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ drawImage }),
    toBlob: (ok: (b: Blob | null) => void, _tipo: string, q: number) => {
      qualidades.push(q);
      const t = tamanhos.shift() ?? 1;
      ok({ size: t, type: 'image/jpeg' } as Blob);
    },
  } as unknown as HTMLCanvasElement;
  return { canvas, drawImage, qualidades };
}

describe('comprimir', () => {
  it('JPEG 0,8 reduzido; tenta qualidade menor acima de 10 MB', async () => {
    const f = canvasFalso([TAMANHO_MAXIMO + 1, 500]);
    const blob = await comprimir({} as CanvasImageSource, 3200, 2400, () => f.canvas);
    expect(blob.size).toBe(500);
    expect(f.canvas.width).toBe(1600);
    expect(f.qualidades).toEqual([0.8, 0.6]);
    const g = canvasFalso([TAMANHO_MAXIMO + 1, TAMANHO_MAXIMO + 1, TAMANHO_MAXIMO + 1]);
    await expect(comprimir({} as CanvasImageSource, 10, 10, () => g.canvas)).rejects.toThrow(
      /grande demais/,
    );
  });
});

describe('navegador', () => {
  it('detecta getUserMedia', () => {
    expect(suportaCameraAoVivo({ mediaDevices: { getUserMedia: vi.fn() } } as never)).toBe(true);
    expect(suportaCameraAoVivo({} as never)).toBe(false);
    expect(suportaCameraAoVivo(undefined)).toBe(false);
  });

  it('GPS opcional: com e sem permissão', async () => {
    const ok = {
      getCurrentPosition: (s: PositionCallback) =>
        s({ coords: { latitude: -11.8, longitude: -55.5 } } as GeolocationPosition),
    } as unknown as Geolocation;
    expect(await lerGeo(ok)).toEqual({ latitude: -11.8, longitude: -55.5 });
    const negado = {
      getCurrentPosition: (_s: PositionCallback, e: PositionErrorCallback) =>
        e({ code: 1 } as GeolocationPositionError),
    } as unknown as Geolocation;
    expect(await lerGeo(negado)).toBeNull();
    expect(await lerGeo(undefined)).toBeNull();
  });

  it('prepararFoto guarda hash, hora e GPS', async () => {
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    const f = await prepararFoto(blob, 'frente', new Date('2026-11-25T14:00:00Z'), {
      latitude: 1,
      longitude: 2,
    });
    expect(f).toMatchObject({
      posicao: 'frente',
      mimetype: 'image/jpeg',
      capturadaEm: '2026-11-25T14:00:00.000Z',
      latitude: 1,
      longitude: 2,
    });
    expect(f.sha256).toHaveLength(64);
  });
});
