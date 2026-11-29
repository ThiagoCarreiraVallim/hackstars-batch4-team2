// Atalho ⌘K (Ctrl+K fora do Mac) que abre o assistente de qualquer tela da gestão.

export const ROTA_ASSISTENTE = '/assistente';

export interface TeclaPressionada {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export function ehAtalhoAssistente(e: TeclaPressionada): boolean {
  return e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
}

/** "⌘K" no Mac, "Ctrl+K" no resto (pelo `navigator.platform` ou o user agent). */
export function rotuloAtalho(plataforma: string | undefined): string {
  return plataforma && /mac|iphone|ipad/i.test(plataforma) ? '⌘K' : 'Ctrl+K';
}
