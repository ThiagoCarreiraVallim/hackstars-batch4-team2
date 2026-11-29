// Estado da visão na URL, para o "Personalizar esta visão" de outras telas abrir aqui e para
// o botão voltar funcionar.
//
// Formato: /visao-personalizada?v=<base64url(JSON da configuração)>
//   - JSON de `ConfigVisao` (@frota/domain, `versao: 1`), em UTF-8, codificado em base64url
//     (RFC 4648 §5: `-` e `_` no lugar de `+` e `/`, sem `=` no fim);
//   - ex.: {"versao":1,"indicador":"gasto","grafico":"barras","linhas":"mes",
//     "colunas":"categoria","filtros":{},"periodo":{"de":"2025-01","ate":"2025-12"}}
//   - quem abre valida com zod (R7) e normaliza; `v` inválido abre a visão padrão.
//   - outras telas montam o link com `hrefVisao(config)`.
import { configVisaoSchema, normalizarConfig, type ConfigVisao } from './config';

export const CAMINHO_VISAO = '/visao-personalizada';

function paraBase64Url(bytes: Uint8Array): string {
  let binario = '';
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function deBase64Url(texto: string): Uint8Array {
  const base64 = texto.replaceAll('-', '+').replaceAll('_', '/');
  const binario = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

export function codificarVisao(config: ConfigVisao): string {
  return paraBase64Url(new TextEncoder().encode(JSON.stringify(config)));
}

/** Lê o `v` da URL; null se ausente, malformado ou fora do schema. */
export function decodificarVisao(v: string | undefined | null): ConfigVisao | null {
  if (!v || v.length > 8000 || !/^[A-Za-z0-9_-]+$/.test(v)) return null;
  try {
    const json: unknown = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(deBase64Url(v)),
    );
    const lido = configVisaoSchema.safeParse(json);
    return lido.success ? normalizarConfig(lido.data) : null;
  } catch {
    return null;
  }
}

export function hrefVisao(config: ConfigVisao): string {
  return `${CAMINHO_VISAO}?v=${codificarVisao(config)}`;
}
