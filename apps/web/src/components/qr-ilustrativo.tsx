// QR ilustrativo (não é lido por câmera): 3 marcas de canto e módulos pseudoaleatórios a
// partir de uma semente, como no artboard. Serve para a demo até o QR real entrar.
import { cx } from '@frota/ui';

const N = 25;

/** Matriz N×N de módulos (true = escuro), determinística pela semente. */
export function modulosQr(semente: number): boolean[] {
  const cantos = [
    [0, 0],
    [0, N - 7],
    [N - 7, 0],
  ] as const;
  const naMarca = (r: number, c: number) => {
    const box = cantos.find(([r0, c0]) => r >= r0 && r < r0 + 7 && c >= c0 && c < c0 + 7);
    if (!box) return null;
    const y = r - box[0];
    const x = c - box[1];
    return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4);
  };
  const perto = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= N - 8) || (r >= N - 8 && c < 8);
  let s = Math.abs(Math.trunc(semente)) % 2_147_483_648;
  const mods: boolean[] = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const m = naMarca(r, c);
      if (m !== null) mods.push(m);
      else if (perto(r, c)) mods.push(false);
      else {
        s = (s * 1_103_515_245 + 12_345) % 2_147_483_648;
        mods.push(Math.floor(s / 65_536) % 2 === 0);
      }
    }
  return mods;
}

/** Semente a partir de um texto (ex.: nome da filial). */
export function sementeDe(texto: string): number {
  return [...texto].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 2_147_483_648, 17);
}

export function QrIlustrativo({
  semente,
  rotulo,
  modulo = 5,
  className,
}: {
  semente: number;
  rotulo: string;
  /** Lado de cada módulo, em px. */
  modulo?: number;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={rotulo}
      className={cx('grid shrink-0 rounded-lg border border-border bg-white p-2', className)}
      style={{ gridTemplateColumns: `repeat(${N}, ${modulo}px)`, gridAutoRows: `${modulo}px` }}
    >
      {modulosQr(semente).map((on, i) => (
        <span key={i} className={on ? 'bg-ink' : 'bg-white'} />
      ))}
    </div>
  );
}
