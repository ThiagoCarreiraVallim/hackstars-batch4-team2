/** Placa Mercosul (ABC1D23) ou modelo antigo (ABC1234), já normalizada. */
export const PLACA_REGEX = /^[A-Z]{3}\d[A-Z\d]\d{2}$/;

/** Remove espaços/hífen e coloca em maiúsculas: "abc-1d23" → "ABC1D23". */
export function normalizarPlaca(placa: string): string {
  return placa.replace(/[\s-]/g, '').toUpperCase();
}

export function placaValida(placa: string): boolean {
  return PLACA_REGEX.test(normalizarPlaca(placa));
}
