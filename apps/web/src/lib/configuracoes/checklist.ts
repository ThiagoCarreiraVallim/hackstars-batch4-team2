// Rascunho do checklist na tela: a pessoa liga/desliga fotos e perguntas, muda "abre chamado"
// e adiciona perguntas; nada vai para a API até "Salvar nova versão". Validação e resumo do
// que muda vêm de @frota/domain (as mesmas regras da API). Roda no navegador e no servidor.
import {
  CATEGORIAS_CHAMADO_C5,
  diffModeloChecklist,
  resumoDiffModeloChecklist,
  validarModeloChecklist,
  type ModeloChecklistEditavel,
  type PerguntaModeloChecklist,
} from '@frota/domain';
import type { CorpoNovaVersao, ModeloChecklist } from './api';

export const CATEGORIAS_CHAMADO = CATEGORIAS_CHAMADO_C5.map((c) => c.nome);
export const BLOCO_NOVAS = 'Perguntas';

export interface PerguntaRascunho extends PerguntaModeloChecklist {
  /** Chave estável na tela (id do item ou `nova-N`). */
  chave: string;
  bloco: string;
}

export interface Rascunho {
  fotos: { id: string; posicao: string; rotulo: string; ativo: boolean; travada: boolean }[];
  perguntas: PerguntaRascunho[];
  novas: number;
}

export function rascunhoInicial(m: ModeloChecklist): Rascunho {
  return {
    fotos: m.fotos.map(({ id, posicao, rotulo, ativo, travada }) => ({
      id,
      posicao,
      rotulo,
      ativo,
      travada,
    })),
    perguntas: m.perguntas.map((p) => ({
      chave: p.id,
      id: p.id,
      bloco: p.bloco,
      rotulo: p.rotulo,
      tipo: p.tipo,
      ativo: p.ativo,
      abreChamado: p.abreChamado,
      respostaProblema: p.respostaProblema,
      categoriaChamado: p.categoriaChamado,
    })),
    novas: 0,
  };
}

const editavel = (r: Pick<Rascunho, 'fotos' | 'perguntas'>): ModeloChecklistEditavel => ({
  fotos: r.fotos,
  perguntas: r.perguntas,
});

export function alternarFoto(r: Rascunho, id: string, ativo: boolean): Rascunho {
  return {
    ...r,
    fotos: r.fotos.map((f) => (f.id === id && !f.travada ? { ...f, ativo } : f)),
  };
}

export function alterarPergunta(
  r: Rascunho,
  chave: string,
  mudanca: Partial<
    Pick<PerguntaRascunho, 'ativo' | 'abreChamado' | 'respostaProblema' | 'categoriaChamado'>
  >,
): Rascunho {
  return {
    ...r,
    perguntas: r.perguntas.map((p) => {
      if (p.chave !== chave) return p;
      const nova = { ...p, ...mudanca };
      return nova.abreChamado ? nova : { ...nova, categoriaChamado: null };
    }),
  };
}

/** Bloco onde a pergunta nova entra: o das perguntas Sim/Não (como a API faz). */
function blocoDasNovas(r: Rascunho): string {
  return r.perguntas.find((p) => p.tipo === 'sim_nao' && p.id)?.bloco ?? BLOCO_NOVAS;
}

export function adicionarPergunta(r: Rascunho, rotulo: string): Rascunho {
  const texto = rotulo.trim().replace(/\s+/g, ' ');
  if (!texto) return r;
  const n = r.novas + 1;
  return {
    ...r,
    novas: n,
    perguntas: [
      ...r.perguntas,
      {
        chave: `nova-${n}`,
        id: null,
        bloco: blocoDasNovas(r),
        rotulo: texto,
        tipo: 'sim_nao',
        ativo: true,
        abreChamado: false,
        respostaProblema: 'sim',
        categoriaChamado: null,
      },
    ],
  };
}

export function removerPerguntaNova(r: Rascunho, chave: string): Rascunho {
  return { ...r, perguntas: r.perguntas.filter((p) => p.id !== null || p.chave !== chave) };
}

/** Blocos na ordem em que aparecem, com as perguntas de cada um. */
export function blocosDoRascunho(r: Rascunho): { titulo: string; perguntas: PerguntaRascunho[] }[] {
  const blocos: { titulo: string; perguntas: PerguntaRascunho[] }[] = [];
  for (const p of r.perguntas) {
    let b = blocos.find((x) => x.titulo === p.bloco);
    if (!b) blocos.push((b = { titulo: p.bloco, perguntas: [] }));
    b.perguntas.push(p);
  }
  return blocos;
}

export function validarRascunho(m: ModeloChecklist, r: Rascunho): string[] {
  return validarModeloChecklist(editavel(r), editavel(rascunhoInicial(m)));
}

export function resumoRascunho(m: ModeloChecklist, r: Rascunho): string[] {
  return resumoDiffModeloChecklist(diffModeloChecklist(editavel(rascunhoInicial(m)), editavel(r)));
}

/** Corpo do POST só com o que mudou (o resto a API copia da versão base). */
export function corpoNovaVersao(m: ModeloChecklist, r: Rascunho): CorpoNovaVersao {
  const fotosAntes = new Map(m.fotos.map((f) => [f.id, f.ativo]));
  const perguntasAntes = new Map(m.perguntas.map((p) => [p.id, p]));
  return {
    versao_base: m.versao,
    fotos: r.fotos
      .filter((f) => fotosAntes.get(f.id) !== f.ativo)
      .map(({ id, ativo }) => ({ id, ativo })),
    perguntas: r.perguntas
      .filter((p) => {
        const antes = p.id ? perguntasAntes.get(p.id) : undefined;
        return (
          !antes ||
          antes.ativo !== p.ativo ||
          antes.rotulo !== p.rotulo ||
          antes.abreChamado !== p.abreChamado ||
          antes.respostaProblema !== p.respostaProblema ||
          antes.categoriaChamado !== p.categoriaChamado
        );
      })
      .map((p) => ({
        id: p.id,
        rotulo: p.rotulo,
        ativo: p.ativo,
        abre_chamado: p.abreChamado,
        resposta_problema: p.respostaProblema,
        categoria_chamado: p.abreChamado ? p.categoriaChamado : null,
      })),
  };
}
