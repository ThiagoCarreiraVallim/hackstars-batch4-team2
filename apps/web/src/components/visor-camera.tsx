// Visor da câmera do checklist (V2-M2). Na captura, moldura tracejada com a foto da mesma
// posição da semana anterior ao fundo, para o condutor repetir o enquadramento. Na demo a
// "foto" é o contorno do veículo (o mock não tem imagem).
import { cx } from '@frota/ui';
import type { FotoAnterior } from '@/lib/dados';

export interface VisorCameraProps {
  estado: 'captura' | 'tremida' | 'boa';
  titulo: string;
  painel: boolean;
  anterior: FotoAnterior | null;
  gps: string;
}

function Contorno({ painel, className }: { painel: boolean; className?: string }) {
  return painel ? (
    <svg
      viewBox="0 0 240 120"
      width="230"
      height="116"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="80" cy="64" r="40" />
      <circle cx="170" cy="64" r="30" />
      <path d="M80 64l22-20M170 64l14-14M60 100h40" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 240 120"
      width="230"
      height="116"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 80V60h58l22-28h58l14 28h64v20z" />
      <circle cx="58" cy="86" r="16" />
      <circle cx="184" cy="86" r="16" />
      <path d="M100 38l-4 20M128 38v20" />
    </svg>
  );
}

export function VisorCamera({ estado, titulo, painel, anterior, gps }: VisorCameraProps) {
  const captura = estado === 'captura';
  return (
    <div
      role="img"
      aria-label={
        captura
          ? `Câmera do app: enquadre ${titulo.toLowerCase()}${anterior ? ` sobre a foto de ${anterior.data}` : ''}`
          : `Foto tirada: ${titulo.toLowerCase()}`
      }
      className="relative flex h-58 items-center justify-center overflow-hidden rounded-2xl bg-ink text-white"
    >
      {captura ? (
        <div className="relative flex h-39 w-68 items-center justify-center rounded-3xl border-[3px] border-dashed border-ciano-claro">
          {anterior && (
            <>
              <Contorno painel={painel} className="opacity-35" />
              <span className="absolute bottom-1.5 text-[11px] font-semibold text-white/80">
                foto de {anterior.data} ao fundo
              </span>
            </>
          )}
        </div>
      ) : (
        <div className="flex h-49 w-78 items-center justify-center rounded-xl bg-primary">
          <Contorno painel={painel} className={cx(estado === 'tremida' && 'blur-[5px]')} />
        </div>
      )}
      <span className="absolute top-3 left-3 rounded-md bg-ink/80 px-2 py-1 text-[11px] font-semibold">
        {gps}
      </span>
      {captura && anterior && (
        <span className="absolute right-3 bottom-3 flex h-14 w-21 items-center justify-center rounded-lg border-2 border-white bg-primary text-[11px]">
          {anterior.data}
        </span>
      )}
    </div>
  );
}
