// Estado do telão da demo (V2-D8) na etapa n (0 = antes do QR; 4 = Prime liberou), por URL.
import type { Telao } from './dados';

export type EstadoPasso = 'feito' | 'agora' | 'aguardando';

export interface TelaoNaEtapa {
  n: number;
  liberado: boolean;
  status: { rotulo: Telao['antes']['prime']; nota: string };
  passos: { id: string; rotulo: string; estado: EstadoPasso; marca: string; sub: string }[];
  kpis: { rotulo: string; valor: string; sub: string; destaque: boolean }[];
  /** Mais recente primeiro. */
  log: Telao['log'];
}

/** Lê ?etapa= e limita a 0..total. */
export function lerEtapa(valor: string | undefined, total: number): number {
  const n = Number(valor);
  return Number.isInteger(n) ? Math.min(Math.max(n, 0), total) : 0;
}

export function telaoNaEtapa(t: Telao, n: number): TelaoNaEtapa {
  const liberado = n >= t.etapas.length;
  const ind = liberado ? t.depois : t.antes;
  return {
    n,
    liberado,
    status: {
      rotulo: ind.prime,
      nota: liberado ? t.notas.liberado : n === 0 ? t.notas.inicio : t.notas.andamento,
    },
    passos: t.etapas.map((e, i) => {
      const estado: EstadoPasso = i < n ? 'feito' : i === n ? 'agora' : 'aguardando';
      return {
        id: e.id,
        rotulo: e.rotulo,
        estado,
        marca: estado === 'feito' ? '✓' : String(i + 1),
        sub: estado === 'feito' ? e.feito : estado === 'agora' ? 'agora' : 'aguardando',
      };
    }),
    kpis: [
      {
        rotulo: 'Checklists em dia',
        valor: ind.checklistsEmDia,
        sub: ind.checklistsSub,
        destaque: liberado,
      },
      {
        rotulo: 'Bloqueados no Prime',
        valor: String(ind.bloqueados),
        sub: ind.bloqueadosSub,
        destaque: liberado,
      },
      {
        rotulo: 'Tempo do jurado',
        valor: liberado ? t.tempoJurado : n > 0 ? '...' : '0:00',
        sub: liberado ? 'min:s do QR à liberação' : 'cronômetro começa no QR',
        destaque: false,
      },
    ],
    log: t.log.slice(0, n + 1).reverse(),
  };
}
