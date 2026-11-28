// Telefone da pessoa (WhatsApp e login no ERP): guardado em E.164 (+5566999990001) na tabela
// telefones_pessoa; uma pessoa pode ter vários. O WhatsApp às vezes entrega o celular
// brasileiro sem o nono dígito; as duas formas são a mesma pessoa.

const DDI_BRASIL = '55';

/**
 * Normaliza para E.164 (`+` e de 8 a 15 dígitos). Número brasileiro sem DDI (DDD + número,
 * 10 ou 11 dígitos) ganha o 55. Prefixo internacional `00` é removido. Inválido = null.
 */
export function normalizarTelefoneE164(numero: string): string | null {
  let d = numero.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if ((d.length === 10 || d.length === 11) && !d.startsWith(DDI_BRASIL) && d[0] !== '0') {
    d = DDI_BRASIL + d;
  }
  if (!/^[1-9]\d{7,14}$/.test(d)) return null;
  return `+${d}`;
}

/** Formas equivalentes do mesmo número (com e sem o nono dígito), só dígitos. */
export function variantesTelefone(numero: string): string[] {
  const d = numero.replace(/\D/g, '');
  const variantes = new Set([d]);
  if (d.startsWith('55') && d.length === 13 && d[4] === '9')
    variantes.add(d.slice(0, 4) + d.slice(5));
  if (d.startsWith('55') && d.length === 12) variantes.add(`${d.slice(0, 4)}9${d.slice(4)}`);
  return [...variantes];
}

/** Variantes já em E.164, para procurar em telefones_pessoa. Vazio se o número é inválido. */
export function variantesTelefoneE164(numero: string): string[] {
  const normalizado = normalizarTelefoneE164(numero);
  return normalizado ? variantesTelefone(normalizado).map((d) => `+${d}`) : [];
}
