import { describe, expect, it, vi } from 'vitest';
import {
  camposGps,
  extensaoAudio,
  formatarDuracao,
  pedirLocalizacao,
  suportaGravacao,
  textoGps,
  type EstadoGps,
} from './campo-chamado';

describe('GPS do chamado', () => {
  it('sem geolocation cai em indisponível', () => {
    const aoMudar = vi.fn();
    pedirLocalizacao(undefined, aoMudar);
    expect(aoMudar).toHaveBeenCalledWith({ situacao: 'indisponivel' });
  });

  it('devolve o ponto quando o condutor permite', () => {
    const aoMudar = vi.fn();
    pedirLocalizacao(
      {
        getCurrentPosition: (ok) =>
          ok({
            coords: { latitude: -12.1, longitude: -55.4, accuracy: 11.6 },
          } as GeolocationPosition),
      },
      aoMudar,
    );
    const e = aoMudar.mock.calls[0]![0] as EstadoGps;
    expect(e).toEqual({ situacao: 'ok', latitude: -12.1, longitude: -55.4, precisao: 11.6 });
    expect(textoGps(e)).toBe('GPS gravado · precisão de 12 m');
    expect(camposGps(e)).toEqual({
      gps: 'ok',
      latitude: '-12.1',
      longitude: '-55.4',
      precisao: '12',
    });
  });

  it('permissão negada vira "negado"; outro erro vira "indisponível"', () => {
    const aoMudar = vi.fn();
    const geo = (code: number) => ({
      getCurrentPosition: (_: unknown, erro?: PositionErrorCallback | null) =>
        erro?.({ code } as GeolocationPositionError),
    });
    pedirLocalizacao(geo(1), aoMudar);
    pedirLocalizacao(geo(3), aoMudar);
    expect(aoMudar.mock.calls.map((c) => c[0].situacao)).toEqual(['negado', 'indisponivel']);
    expect(camposGps({ situacao: 'negado' })).toMatchObject({ gps: 'negado', latitude: '' });
    expect(camposGps({ situacao: 'buscando' }).gps).toBe('indisponivel');
    expect(textoGps({ situacao: 'negado' })).toContain('negado');
    expect(textoGps({ situacao: 'buscando' })).toContain('buscando');
    expect(textoGps({ situacao: 'indisponivel' })).toContain('Sem GPS');
  });
});

describe('gravação de áudio', () => {
  it('só com MediaRecorder e getUserMedia', () => {
    expect(suportaGravacao({})).toBe(false);
    expect(suportaGravacao({ MediaRecorder: class {} })).toBe(false);
    expect(
      suportaGravacao({
        MediaRecorder: class {},
        navigator: { mediaDevices: { getUserMedia: () => null } },
      }),
    ).toBe(true);
  });

  it('formata a duração e a extensão do arquivo', () => {
    expect(formatarDuracao(7)).toBe('0:07');
    expect(formatarDuracao(61.9)).toBe('1:01');
    expect(formatarDuracao(-3)).toBe('0:00');
    expect(extensaoAudio('audio/webm;codecs=opus')).toBe('webm');
    expect(extensaoAudio('audio/mp4')).toBe('m4a');
    expect(extensaoAudio('')).toBe('webm');
  });
});
