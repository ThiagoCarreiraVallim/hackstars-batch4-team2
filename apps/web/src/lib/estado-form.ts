// Estado devolvido pelas Server Actions dos formulários da gestão (useActionState).
export interface EstadoForm {
  ok: boolean | null;
  mensagem?: string;
  erros?: Record<string, string>;
}

export const ESTADO_INICIAL: EstadoForm = { ok: null };

/** Lista "Rótulo: mensagem" na ordem dos rótulos conhecidos; chaves sem rótulo vão no fim. */
export function listarErros(
  erros: Record<string, string> | undefined,
  rotulos: Record<string, string>,
): string[] {
  if (!erros) return [];
  const conhecidas = Object.keys(rotulos).filter((k) => erros[k]);
  const outras = Object.keys(erros).filter((k) => !(k in rotulos));
  return [...conhecidas, ...outras].map((k) => `${rotulos[k] ?? k}: ${erros[k]}`);
}
