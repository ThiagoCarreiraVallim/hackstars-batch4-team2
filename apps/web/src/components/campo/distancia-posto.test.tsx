import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DistanciaPosto, esquecerPosicao, pedirPosicao, posicaoUmaVez } from './distancia-posto';

type Geo = Pick<Geolocation, 'getCurrentPosition'>;

const geoOk = (latitude: number, longitude: number): Geo => ({
  getCurrentPosition: vi.fn((ok: PositionCallback) =>
    ok({ coords: { latitude, longitude } } as GeolocationPosition),
  ),
});

afterEach(() => esquecerPosicao());

describe('pedirPosicao', () => {
  it('devolve só latitude e longitude', async () => {
    await expect(pedirPosicao(geoOk(-11.86, -55.5))).resolves.toEqual({
      latitude: -11.86,
      longitude: -55.5,
    });
  });

  it('null sem suporte, sem permissão ou com exceção', async () => {
    await expect(pedirPosicao(undefined)).resolves.toBeNull();
    const negado: Geo = {
      getCurrentPosition: (_ok, erro) => erro?.({ code: 1 } as GeolocationPositionError),
    };
    await expect(pedirPosicao(negado)).resolves.toBeNull();
    const quebrado: Geo = {
      getCurrentPosition: () => {
        throw new Error('sem contexto seguro');
      },
    };
    await expect(pedirPosicao(quebrado)).resolves.toBeNull();
  });
});

describe('posicaoUmaVez', () => {
  it('pergunta ao navegador uma vez só', async () => {
    const geo = geoOk(-11.86, -55.5);
    await posicaoUmaVez(geo);
    await posicaoUmaVez(geo);
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
  });
});

describe('DistanciaPosto', () => {
  it('no servidor (sem posição) não mostra nada', () => {
    expect(renderToStaticMarkup(<DistanciaPosto latitude={-11.85} longitude={-55.49} />)).toBe('');
    expect(renderToStaticMarkup(<DistanciaPosto latitude={null} longitude={null} />)).toBe('');
  });
});
