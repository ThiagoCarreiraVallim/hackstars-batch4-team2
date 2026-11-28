// Adaptador MOCK: gera um QR de demonstração e simula a leitura pelo celular depois de
// alguns segundos. Estado em memória do processo (some ao reiniciar o servidor).
import {
  QR_VALIDADE_MS,
  type AdaptadorWhatsapp,
  type QrCode,
  type StatusWhatsapp,
} from './adaptador';

/** Depois de gerar o QR, a "leitura" acontece sozinha neste tempo. */
export const MOCK_CONEXAO_MS = 8_000;

interface EstadoMock {
  qrGeradoEm: number | null;
  conectadoEm: number | null;
}

/** Imagem SVG em base64 parecida com um QR (não é um QR válido; é só para a demo). */
export function qrDemo(semente: number): string {
  const n = 25;
  let a = semente >>> 0 || 1;
  const rand = () => (a = (Math.imul(a, 1103515245) + 12345) >>> 0) / 4294967296;
  const finder = (x: number, y: number) => {
    const em = (ox: number, oy: number) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
    const borda = (ox: number, oy: number) => {
      const dx = x - ox;
      const dy = y - oy;
      return (
        dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)
      );
    };
    if (em(0, 0)) return borda(0, 0);
    if (em(n - 7, 0)) return borda(n - 7, 0);
    if (em(0, n - 7)) return borda(0, n - 7);
    return null;
  };
  let rects = '';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const f = finder(x, y);
      if (f ?? rand() < 0.48) rects += `<rect x="${x + 2}" y="${y + 2}" width="1" height="1"/>`;
    }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><g fill="#1A093F">${rects}</g></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export class AdaptadorMock implements AdaptadorWhatsapp {
  private estado: EstadoMock = { qrGeradoEm: null, conectadoEm: null };

  constructor(
    private readonly instancia: string,
    private readonly agora: () => number = Date.now,
  ) {}

  /** Uma instância por processo (sobrevive ao HMR do Next em dev). */
  static compartilhado(instancia: string): AdaptadorMock {
    const g = globalThis as { __frotaWhatsappMock?: AdaptadorMock };
    return (g.__frotaWhatsappMock ??= new AdaptadorMock(instancia));
  }

  async status(): Promise<StatusWhatsapp> {
    const t = this.agora();
    const { qrGeradoEm } = this.estado;
    // simula o celular lendo o QR enquanto ele ainda vale
    if (
      !this.estado.conectadoEm &&
      qrGeradoEm !== null &&
      t - qrGeradoEm >= MOCK_CONEXAO_MS &&
      t - qrGeradoEm < QR_VALIDADE_MS
    ) {
      this.estado.conectadoEm = qrGeradoEm + MOCK_CONEXAO_MS;
    }
    const conectado = this.estado.conectadoEm !== null;
    const aguardando = !conectado && qrGeradoEm !== null && t - qrGeradoEm < QR_VALIDADE_MS;
    return {
      modo: 'mock',
      instancia: this.instancia,
      estado: conectado ? 'conectado' : aguardando ? 'aguardando_leitura' : 'desconectado',
      numero: conectado ? '+55 66 99876-0360' : null,
      nome: conectado ? 'Frota 360 · Agente (demo)' : null,
    };
  }

  async gerarQr(): Promise<QrCode> {
    const t = this.agora();
    this.estado = { qrGeradoEm: t, conectadoEm: null };
    return { imagem: qrDemo(t), expiraEm: new Date(t + QR_VALIDADE_MS).toISOString() };
  }

  async desconectar(): Promise<void> {
    this.estado = { qrGeradoEm: null, conectadoEm: null };
  }
}
