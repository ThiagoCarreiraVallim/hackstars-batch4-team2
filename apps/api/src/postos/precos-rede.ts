// "Preços da rede" por cidade e produto (#91): menor preço, média, posto mais barato e data
// da coleta, a partir do preço vigente de cada (posto, produto). Função pura; o repositório
// entrega as linhas vigentes (DISTINCT ON no Postgres).
import { PRODUTOS_POSTO, type ProdutoPosto } from '@frota/domain';
import type { PrecoAtual } from './postos.schema';

/** Preço vigente de um posto para um produto, com os dados do posto que a tabela usa. */
export interface PrecoVigenteRede extends PrecoAtual {
  postoId: string;
  posto: string;
  cidade: string | null;
  uf: string | null;
  /** Dia do relatório em que o preço foi coletado. */
  coletadoEm: Date;
}

export interface ResumoPrecoRede {
  cidade: string | null;
  uf: string | null;
  produto: ProdutoPosto;
  /** Postos da cidade com preço vigente para o produto. */
  postos: number;
  menorPreco: number;
  maiorPreco: number;
  /** Média simples dos preços vigentes (3 casas, como o Prime). */
  mediaPreco: number;
  maisBarato: { id: string; nome: string; preco: number; origem: PrecoAtual['origem'] };
  /** Preços vigentes corrigidos à mão no Cadastro. */
  manuais: number;
  /** A coleta mais recente entre os preços do grupo (AAAA-MM-DD na resposta). */
  coletadoEm: Date;
  /** A atualização de preço mais recente do grupo. */
  atualizadoEm: Date;
}

const arred3 = (n: number) => Math.round(n * 1000) / 1000;
const ordemProduto = (p: ProdutoPosto) => PRODUTOS_POSTO.indexOf(p);
const maisRecente = (a: Date, b: Date) => (a.getTime() >= b.getTime() ? a : b);

/** Agrupa por cidade e produto; cidade em ordem alfabética, produto na ordem do domínio. */
export function resumirPrecosRede(linhas: PrecoVigenteRede[]): ResumoPrecoRede[] {
  const grupos = new Map<string, PrecoVigenteRede[]>();
  for (const l of linhas) {
    const chave = `${l.cidade ?? ''}\u0000${l.produto}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), l]);
  }
  return [...grupos.values()]
    .map((g): ResumoPrecoRede => {
      const barato = [...g].sort(
        (a, b) => a.preco - b.preco || a.posto.localeCompare(b.posto, 'pt-BR'),
      )[0]!;
      const soma = g.reduce((s, l) => s + l.preco, 0);
      return {
        cidade: barato.cidade,
        uf: barato.uf,
        produto: barato.produto,
        postos: g.length,
        menorPreco: barato.preco,
        maiorPreco: Math.max(...g.map((l) => l.preco)),
        mediaPreco: arred3(soma / g.length),
        maisBarato: {
          id: barato.postoId,
          nome: barato.posto,
          preco: barato.preco,
          origem: barato.origem,
        },
        manuais: g.filter((l) => l.origem === 'manual').length,
        coletadoEm: g.map((l) => l.coletadoEm).reduce(maisRecente),
        atualizadoEm: g.map((l) => l.atualizadoEm).reduce(maisRecente),
      };
    })
    .sort(
      (a, b) =>
        (a.cidade ?? '\uffff').localeCompare(b.cidade ?? '\uffff', 'pt-BR') ||
        ordemProduto(a.produto) - ordemProduto(b.produto),
    );
}
