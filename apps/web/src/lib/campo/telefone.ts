// Máscara de telefone do /campo (LGPD): mostra o DDD e os 4 últimos dígitos.
// "+5565999990001" → "(65) •••••-0001"; fixo de 8 dígitos → "(65) ••••-0001".

export function mascararTelefone(telefone: string): string {
  let d = telefone.replace(/\D/g, '');
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  if (d.length < 10) return '(••) •••••-••••';
  const ddd = d.slice(0, 2);
  const numero = d.slice(2);
  return `(${ddd}) ${'•'.repeat(numero.length - 4)}-${numero.slice(-4)}`;
}
