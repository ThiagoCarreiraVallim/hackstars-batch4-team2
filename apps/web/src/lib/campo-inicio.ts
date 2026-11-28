// Modal "Escanear o veículo" do início do /campo (V2-M1), por URL e sem JS no cliente:
// ?qr=mirar (câmera) → ?qr=lido (veículo confirmado); ?qr=placa para digitar a placa.
import { placaValida } from '@frota/domain';

export type EtapaQr = 'mirar' | 'placa' | 'lido';

export interface ModalQr {
  etapa: EtapaQr;
  /** Placa digitada (normalizada) ou a do QR do veículo da semana. */
  placa: string;
  /** Mensagem quando a placa digitada é inválida. */
  erro: string | null;
}

const normalizar = (p: string) => p.replace(/[\s-]/g, '').toUpperCase();

/** Lê a URL. Placa digitada inválida volta para a etapa "placa" com erro. */
export function lerModalQr(
  q: { qr?: string; placa?: string },
  placaDaSemana: string,
): ModalQr | null {
  const etapa = (['mirar', 'placa', 'lido'] as const).find((e) => e === q.qr);
  if (!etapa) return null;
  const digitada = q.placa ? normalizar(q.placa) : null;
  if (etapa === 'lido' && digitada && !placaValida(digitada))
    return {
      etapa: 'placa',
      placa: digitada,
      erro: 'Placa inválida. Confira as letras e números.',
    };
  return { etapa, placa: digitada ?? normalizar(placaDaSemana), erro: null };
}

/** Monta a URL do início mantendo o cenário da demo. */
export function urlInicio(cenario: string, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({ demo: cenario, ...extra });
  return `/campo?${q}`;
}
