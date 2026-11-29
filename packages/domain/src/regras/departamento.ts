// Departamentos editáveis (C4): o código é um slug estável gerado do nome na criação.
// Renomear muda só o nome; o código não muda mais.

/** "Locação de Máquinas" → "locacao_de_maquinas" (sem acento, minúsculo, `_`, até 50). */
export function slugDepartamento(nome: string): string {
  const slug = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 46)
    .replace(/_+$/, '');
  return slug || 'departamento';
}

/** Primeiro código livre: `base`, depois `base_2`, `base_3`... */
export function codigoLivreDepartamento(base: string, existentes: Iterable<string>): string {
  const usados = new Set(existentes);
  if (!usados.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidato = `${base}_${n}`;
    if (!usados.has(candidato)) return candidato;
  }
}

/** Nome do departamento: trim e espaços simples; 2 a 60 caracteres. */
export function normalizarNomeDepartamento(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ');
}
