/** Placa Mercosul (ABC1D23) ou modelo antigo (ABC1234), já normalizada. */
export const PLACA_REGEX = /^[A-Z]{3}\d[A-Z\d]\d{2}$/;

/** Remove espaços/hífen e coloca em maiúsculas: "abc-1d23" → "ABC1D23". */
export function normalizarPlaca(placa: string): string {
  return placa.replace(/[\s-]/g, '').toUpperCase();
}

export function placaValida(placa: string): boolean {
  return PLACA_REGEX.test(normalizarPlaca(placa));
}

/** Letra que substitui o 2º dígito na conversão para o Mercosul (0 → A ... 9 → J). */
const LETRA_MERCOSUL = 'ABCDEFGHIJ';

/**
 * A mesma placa no formato Mercosul. A conversão do modelo antigo é determinística: o 2º
 * dígito (5º caractere) vira a letra de mesma posição (ABC1234 → ABC1C34). Placa que já é
 * Mercosul (ou inválida) volta só normalizada.
 */
export function placaMercosul(placa: string): string {
  const p = normalizarPlaca(placa);
  if (!/^[A-Z]{3}\d{4}$/.test(p)) return p;
  return `${p.slice(0, 4)}${LETRA_MERCOSUL[Number(p[4])]}${p.slice(5)}`;
}

/**
 * A placa nos dois formatos, quando existe o outro: ABC1234 → [ABC1234, ABC1C34];
 * ABC1C34 → [ABC1C34, ABC1234]; ABC1K34 (série nova, sem equivalente antigo) → [ABC1K34].
 */
export function formasDaPlaca(placa: string): string[] {
  const p = normalizarPlaca(placa);
  if (/^[A-Z]{3}\d{4}$/.test(p)) return [p, placaMercosul(p)];
  const m = /^([A-Z]{3}\d)([A-J])(\d{2})$/.exec(p);
  if (m) return [p, `${m[1]}${LETRA_MERCOSUL.indexOf(m[2]!)}${m[3]}`];
  return [p];
}
