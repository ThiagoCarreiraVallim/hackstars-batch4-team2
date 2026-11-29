// Markdown mínimo da resposta do assistente: parágrafos, listas (com "-", "*", "•" ou "1.") e
// **negrito**. Vira estrutura (nunca HTML), então nada do texto do modelo é interpretado como
// marcação da página.

export type Trecho = { texto: string; negrito: boolean };
export type Bloco =
  | { tipo: 'paragrafo'; linhas: Trecho[][] }
  | { tipo: 'lista'; ordenada: boolean; itens: Trecho[][] };

const ITEM = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/;

/** "a **b** c" → trechos com e sem negrito. Asterisco sem par fica como está. */
export function trechos(linha: string): Trecho[] {
  const partes = linha.split(/\*\*(.+?)\*\*/g);
  return partes
    .map((texto, i) => ({ texto, negrito: i % 2 === 1 }))
    .filter((t) => t.texto.length > 0);
}

export function blocosDoTexto(texto: string): Bloco[] {
  const blocos: Bloco[] = [];
  for (const parte of texto.replace(/\r\n/g, '\n').split(/\n{2,}/)) {
    const linhas = parte.split('\n').filter((l) => l.trim());
    let paragrafo: Trecho[][] = [];
    let lista: { ordenada: boolean; itens: Trecho[][] } | null = null;
    const fecharParagrafo = () => {
      if (paragrafo.length) blocos.push({ tipo: 'paragrafo', linhas: paragrafo });
      paragrafo = [];
    };
    const fecharLista = () => {
      if (lista) blocos.push({ tipo: 'lista', ...lista });
      lista = null;
    };
    for (const linha of linhas) {
      const item = ITEM.exec(linha);
      if (item) {
        fecharParagrafo();
        const ordenada = item[1] !== undefined;
        if (lista && (lista as { ordenada: boolean }).ordenada !== ordenada) fecharLista();
        lista ??= { ordenada, itens: [] };
        lista.itens.push(trechos(item[2]!.trim()));
      } else {
        fecharLista();
        paragrafo.push(trechos(linha.trim()));
      }
    }
    fecharParagrafo();
    fecharLista();
  }
  return blocos;
}
