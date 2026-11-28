// Recursos do navegador usados no "Abrir chamado" do /campo (M4): GPS e gravação de áudio.
// Funções puras que recebem o objeto do navegador, para testar sem DOM.

export type EstadoGps =
  | { situacao: 'buscando' }
  | { situacao: 'ok'; latitude: number; longitude: number; precisao: number }
  | { situacao: 'negado' }
  | { situacao: 'indisponivel' };

/** Texto curto do cartão do veículo. O ponto exato não aparece na tela (R6). */
export function textoGps(e: EstadoGps): string {
  switch (e.situacao) {
    case 'buscando':
      return 'GPS: buscando o local...';
    case 'ok':
      return `GPS gravado · precisão de ${Math.round(e.precisao)} m`;
    case 'negado':
      return 'GPS negado · diga onde está na descrição';
    default:
      return 'Sem GPS · diga onde está na descrição';
  }
}

/** Valores dos campos escondidos do formulário. */
export function camposGps(
  e: EstadoGps,
): Record<'gps' | 'latitude' | 'longitude' | 'precisao', string> {
  if (e.situacao !== 'ok')
    return {
      gps: e.situacao === 'negado' ? 'negado' : 'indisponivel',
      latitude: '',
      longitude: '',
      precisao: '',
    };
  return {
    gps: 'ok',
    latitude: String(e.latitude),
    longitude: String(e.longitude),
    precisao: String(Math.round(e.precisao)),
  };
}

type Geo = Pick<Geolocation, 'getCurrentPosition'>;

/** Pede o local uma vez. Sem geolocation (ou em http), cai em "indisponível". */
export function pedirLocalizacao(geo: Geo | undefined, aoMudar: (e: EstadoGps) => void): void {
  if (!geo) {
    aoMudar({ situacao: 'indisponivel' });
    return;
  }
  geo.getCurrentPosition(
    (p) =>
      aoMudar({
        situacao: 'ok',
        latitude: p.coords.latitude,
        longitude: p.coords.longitude,
        precisao: p.coords.accuracy,
      }),
    (erro) => aoMudar({ situacao: erro.code === 1 ? 'negado' : 'indisponivel' }),
    { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
  );
}

/** O botão "Gravar áudio" só aparece se o navegador grava (MediaRecorder + microfone). */
export function suportaGravacao(ambiente: {
  MediaRecorder?: unknown;
  navigator?: { mediaDevices?: { getUserMedia?: unknown } };
}): boolean {
  return (
    typeof ambiente.MediaRecorder === 'function' &&
    typeof ambiente.navigator?.mediaDevices?.getUserMedia === 'function'
  );
}

/** Limite do áudio: 1 minuto a 32 kbit/s cabe no envio do formulário. */
export const LIMITE_AUDIO_SEGUNDOS = 60;
export const TAXA_AUDIO_BPS = 32_000;

/** 7 → "0:07". */
export function formatarDuracao(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Extensão do arquivo pelo tipo do gravador ("audio/webm;codecs=opus" → "webm"). */
export function extensaoAudio(tipo: string): string {
  const sub = tipo.split(';')[0]!.split('/')[1];
  return sub === 'mp4' ? 'm4a' : sub || 'webm';
}
