// F14: edição do modelo de checklist pela gestão de frota. Cada gravação vira uma versão nova
// (o checklist antigo continua na versão em que foi feito). Aqui ficam a validação do que a
// pessoa montou na tela e a diferença entre a versão vigente e a nova, usada na auditoria e
// no resumo "O que muda nesta versão".
import { CATEGORIAS_CHAMADO_C5, normalizarTexto } from './chamado';

/** A IA lê o hodômetro desta foto (#53): ela não pode ser desligada. */
export const POSICAO_FOTO_PAINEL = 'painel_hodometro';

/** Tipos de item que a tela edita como pergunta. Os outros são copiados sem mudança. */
export const TIPOS_PERGUNTA_CHECKLIST = ['sim_nao', 'ok_nok'] as const;
export type TipoPerguntaChecklist = (typeof TIPOS_PERGUNTA_CHECKLIST)[number];

export const ROTULO_PERGUNTA_MIN = 5;
export const ROTULO_PERGUNTA_MAX = 120;

export interface FotoModeloChecklist {
  id: string;
  posicao: string;
  rotulo: string;
  ativo: boolean;
}

export interface PerguntaModeloChecklist {
  /** null = pergunta nova, ainda sem item no banco. */
  id: string | null;
  rotulo: string;
  tipo: TipoPerguntaChecklist;
  ativo: boolean;
  abreChamado: boolean;
  /** Só `sim_nao`: qual resposta é problema. Em `ok_nok` o problema é sempre `nok`. */
  respostaProblema: 'sim' | 'nao' | null;
  categoriaChamado: string | null;
}

export interface ModeloChecklistEditavel {
  fotos: FotoModeloChecklist[];
  perguntas: PerguntaModeloChecklist[];
}

/** Listas de rótulos, na ordem do modelo. */
export interface DiffModeloChecklist {
  fotos: { ligadas: string[]; desligadas: string[] };
  perguntas: { criadas: string[]; ligadas: string[]; desligadas: string[]; alteradas: string[] };
}

const NOMES_CATEGORIAS = new Set(CATEGORIAS_CHAMADO_C5.map((c) => c.nome));

/** "Óleo do motor" → "oleo_do_motor" (chave estável do item nas respostas e nas regras). */
export function codigoItem(rotulo: string): string {
  return rotulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/** Código de uma pergunta nova sem repetir os que o modelo já tem (`_2`, `_3`…). */
export function codigoNovaPergunta(rotulo: string, existentes: Iterable<string>): string {
  const usados = new Set(existentes);
  const base = codigoItem(rotulo) || 'pergunta';
  if (!usados.has(base)) return base;
  let n = 2;
  while (usados.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

/**
 * Mensagens para a pessoa corrigir antes de gravar. Lista vazia = pode gravar. Com `atual`, o
 * tamanho do rótulo só é cobrado de pergunta nova ou renomeada (itens antigos como "GPS" ficam).
 */
export function validarModeloChecklist(
  novo: ModeloChecklistEditavel,
  atual?: ModeloChecklistEditavel,
): string[] {
  const mensagens: string[] = [];
  if (!novo.perguntas.some((p) => p.ativo)) mensagens.push('Deixe pelo menos uma pergunta ligada.');
  if (novo.fotos.some((f) => f.posicao === POSICAO_FOTO_PAINEL && !f.ativo)) {
    mensagens.push('A foto do painel não pode ser desligada: é dela que a IA lê o hodômetro.');
  }
  const rotulosAtuais = new Map(atual?.perguntas.map((p) => [p.id, p.rotulo.trim()]));
  const vistos = new Set<string>();
  for (const p of novo.perguntas) {
    const rotulo = p.rotulo.trim();
    const cobrarTamanho = !atual || !p.id || rotulosAtuais.get(p.id) !== rotulo;
    if (
      cobrarTamanho &&
      (rotulo.length < ROTULO_PERGUNTA_MIN || rotulo.length > ROTULO_PERGUNTA_MAX)
    ) {
      mensagens.push(
        `A pergunta precisa ter de ${ROTULO_PERGUNTA_MIN} a ${ROTULO_PERGUNTA_MAX} caracteres: ${rotulo || '(vazia)'}.`,
      );
    }
    const chave = normalizarTexto(rotulo).replace(/[?!.]+$/, '');
    if (chave && vistos.has(chave)) mensagens.push(`Pergunta repetida: ${rotulo}.`);
    vistos.add(chave);
    if (p.abreChamado && !p.categoriaChamado) {
      mensagens.push(`Escolha a categoria do chamado de: ${rotulo}.`);
    } else if (p.categoriaChamado && !NOMES_CATEGORIAS.has(p.categoriaChamado)) {
      mensagens.push(`Categoria de chamado desconhecida em: ${rotulo}.`);
    }
    if (p.tipo === 'sim_nao' && !p.respostaProblema) {
      mensagens.push(`Diga qual resposta é problema em: ${rotulo}.`);
    }
  }
  return mensagens;
}

const mesmaConfiguracao = (a: PerguntaModeloChecklist, b: PerguntaModeloChecklist) =>
  a.rotulo.trim() === b.rotulo.trim() &&
  a.abreChamado === b.abreChamado &&
  (a.respostaProblema ?? null) === (b.respostaProblema ?? null) &&
  (a.abreChamado ? a.categoriaChamado : null) === (b.abreChamado ? b.categoriaChamado : null);

/** O que muda da versão `atual` para a `novo` (pareando por id). */
export function diffModeloChecklist(
  atual: ModeloChecklistEditavel,
  novo: ModeloChecklistEditavel,
): DiffModeloChecklist {
  const diff: DiffModeloChecklist = {
    fotos: { ligadas: [], desligadas: [] },
    perguntas: { criadas: [], ligadas: [], desligadas: [], alteradas: [] },
  };
  const fotosAtuais = new Map(atual.fotos.map((f) => [f.id, f]));
  for (const f of novo.fotos) {
    const antes = fotosAtuais.get(f.id);
    if (!antes || antes.ativo === f.ativo) continue;
    diff.fotos[f.ativo ? 'ligadas' : 'desligadas'].push(f.rotulo);
  }
  const perguntasAtuais = new Map(atual.perguntas.map((p) => [p.id, p]));
  for (const p of novo.perguntas) {
    const antes = p.id ? perguntasAtuais.get(p.id) : undefined;
    if (!antes) {
      diff.perguntas.criadas.push(p.rotulo.trim());
      continue;
    }
    if (antes.ativo !== p.ativo) diff.perguntas[p.ativo ? 'ligadas' : 'desligadas'].push(p.rotulo);
    if (!mesmaConfiguracao(antes, p)) diff.perguntas.alteradas.push(p.rotulo.trim());
  }
  return diff;
}

export function diffVazio(diff: DiffModeloChecklist): boolean {
  return [...Object.values(diff.fotos), ...Object.values(diff.perguntas)].every(
    (l) => l.length === 0,
  );
}

/** Linhas legíveis do diff ("Foto desligada: Traseira"), para o diálogo e o histórico. */
export function resumoDiffModeloChecklist(diff: DiffModeloChecklist): string[] {
  const linhas: string[] = [];
  const add = (titulo: string, itens: string[]) => {
    if (itens.length) linhas.push(`${titulo}: ${itens.join(', ')}`);
  };
  add(diff.fotos.ligadas.length > 1 ? 'Fotos ligadas' : 'Foto ligada', diff.fotos.ligadas);
  add(
    diff.fotos.desligadas.length > 1 ? 'Fotos desligadas' : 'Foto desligada',
    diff.fotos.desligadas,
  );
  add(
    diff.perguntas.criadas.length > 1 ? 'Perguntas novas' : 'Pergunta nova',
    diff.perguntas.criadas,
  );
  add(
    diff.perguntas.ligadas.length > 1 ? 'Perguntas ligadas' : 'Pergunta ligada',
    diff.perguntas.ligadas,
  );
  add(
    diff.perguntas.desligadas.length > 1 ? 'Perguntas desligadas' : 'Pergunta desligada',
    diff.perguntas.desligadas,
  );
  add(
    diff.perguntas.alteradas.length > 1 ? 'Perguntas alteradas' : 'Pergunta alterada',
    diff.perguntas.alteradas,
  );
  return linhas;
}
