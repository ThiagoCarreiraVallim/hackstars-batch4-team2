// Dígitos verificadores de CPF, CNPJ e RENAVAM. Usados para gerar dados fictícios válidos
// (pseudonimização, seed) e para validar o que chega dos fornecedores. O CPF validado fica em
// lgpd.ts (validarCpf), aqui só o cálculo do dígito.

function digitosCpf(base: number[]): number {
  const soma = base.reduce((acc, d, i) => acc + d * (base.length + 1 - i), 0);
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}

/** 9 dígitos → CPF de 11 dígitos com os verificadores certos. */
export function completarCpf(base9: string): string {
  if (!/^\d{9}$/.test(base9)) throw new Error('A base do CPF tem 9 dígitos.');
  const d = [...base9].map(Number);
  const d1 = digitosCpf(d);
  const d2 = digitosCpf([...d, d1]);
  return `${base9}${d1}${d2}`;
}

function digitoCnpj(base: number[]): number {
  const pesos =
    base.length === 12
      ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const soma = base.reduce((acc, d, i) => acc + d * pesos[i]!, 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** 12 dígitos → CNPJ de 14 dígitos com os verificadores certos. */
export function completarCnpj(base12: string): string {
  if (!/^\d{12}$/.test(base12)) throw new Error('A base do CNPJ tem 12 dígitos.');
  const d = [...base12].map(Number);
  const d1 = digitoCnpj(d);
  const d2 = digitoCnpj([...d, d1]);
  return `${base12}${d1}${d2}`;
}

/** Aceita com ou sem pontuação ("12.345.678/0001-95"). */
export function validarCnpj(cnpj: string): boolean {
  const d = cnpj.replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  return completarCnpj(d.slice(0, 12)) === d;
}

/** 10 dígitos → RENAVAM de 11 dígitos com o verificador certo. */
export function completarRenavam(base10: string): string {
  if (!/^\d{10}$/.test(base10)) throw new Error('A base do RENAVAM tem 10 dígitos.');
  const pesos = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const soma = [...base10].reduce((acc, c, i) => acc + Number(c) * pesos[i]!, 0);
  const resto = (soma * 10) % 11;
  return `${base10}${resto === 10 ? 0 : resto}`;
}

export function validarRenavam(renavam: string): boolean {
  const d = renavam.replace(/\D/g, '').padStart(11, '0');
  return d.length === 11 && completarRenavam(d.slice(0, 10)) === d;
}
