// R1 (LGPD): dados pessoais aparecem mascarados por padrão. Só perfis com a permissão
// `dados_pessoais:ler` (ver @frota/auth) veem o valor completo.

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** Valida os dígitos verificadores do CPF. */
export function validarCpf(cpf: string): boolean {
  const d = somenteDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (len: number) => {
    let soma = 0;
    for (let i = 0; i < len; i++) soma += Number(d[i]) * (len + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

/** "123.456.789-09" → "***.456.789-**". Valor malformado vira máscara total (nunca vaza). */
export function mascararCpf(cpf: string): string {
  const d = somenteDigitos(cpf);
  if (d.length !== 11) return '***.***.***-**';
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

/** CNH (11 dígitos): mostra só os 4 últimos. "12345678901" → "*******8901". */
export function mascararCnh(cnh: string): string {
  const d = somenteDigitos(cnh);
  if (d.length !== 11) return '***********';
  return `${'*'.repeat(7)}${d.slice(7)}`;
}
