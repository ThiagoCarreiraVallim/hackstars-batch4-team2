// Câmera do checklist no navegador: compressão (lado maior ≤ 1600 px, JPEG 0,8, ≤ 10 MB),
// SHA-256 com crypto.subtle e GPS opcional. Sem galeria no fluxo normal.
import type { FotoCapturada } from './rascunho';

export const LADO_MAXIMO = 1600;
export const QUALIDADE_JPEG = 0.8;
/** Mesmo limite da API (TAMANHO_MAXIMO_EVIDENCIA). */
export const TAMANHO_MAXIMO = 10 * 1024 * 1024;

export function dimensoes(largura: number, altura: number, max = LADO_MAXIMO) {
  const maior = Math.max(largura, altura);
  if (maior <= max) return { largura, altura };
  const f = max / maior;
  return { largura: Math.round(largura * f), altura: Math.round(altura * f) };
}

export function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(dados: Blob | ArrayBuffer): Promise<string> {
  const buf = dados instanceof ArrayBuffer ? dados : await dados.arrayBuffer();
  return hex(await crypto.subtle.digest('SHA-256', buf));
}

export function suportaCameraAoVivo(nav: Partial<Navigator> | undefined = globalThis.navigator) {
  return typeof nav?.mediaDevices?.getUserMedia === 'function';
}

/** Desenha a fonte num canvas reduzido e gera JPEG; tenta qualidade menor se passar de 10 MB. */
export async function comprimir(
  fonte: CanvasImageSource,
  largura: number,
  altura: number,
  criarCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
): Promise<Blob> {
  const d = dimensoes(largura, altura);
  const canvas = criarCanvas();
  canvas.width = d.largura;
  canvas.height = d.altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível processar a foto.');
  ctx.drawImage(fonte, 0, 0, d.largura, d.altura);
  for (const q of [QUALIDADE_JPEG, 0.6, 0.4]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', q));
    if (blob && blob.size <= TAMANHO_MAXIMO) return blob;
  }
  throw new Error('A foto ficou grande demais. Tire de novo.');
}

/** GPS opcional: sem permissão ou sem sinal, segue sem. */
export function lerGeo(
  geo: Geolocation | undefined = globalThis.navigator?.geolocation,
  tempoMs = 4000,
): Promise<{ latitude: number; longitude: number } | null> {
  if (!geo) return Promise.resolve(null);
  return new Promise((ok) => {
    geo.getCurrentPosition(
      (p) => ok({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      () => ok(null),
      { enableHighAccuracy: false, timeout: tempoMs, maximumAge: 60_000 },
    );
  });
}

/** Foto pronta para o rascunho: hash, hora da captura e GPS. */
export async function prepararFoto(
  blob: Blob,
  posicao: string,
  agora = new Date(),
  geo: { latitude: number; longitude: number } | null = null,
): Promise<FotoCapturada> {
  return {
    posicao,
    blob,
    sha256: await sha256Hex(blob),
    mimetype: blob.type || 'image/jpeg',
    capturadaEm: agora.toISOString(),
    latitude: geo?.latitude ?? null,
    longitude: geo?.longitude ?? null,
  };
}
