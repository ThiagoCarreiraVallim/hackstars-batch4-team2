// Chamados abertos a partir das respostas Sim/Não do checklist (F03, issue #54). Vale para o
// PWA e para o WhatsApp: a regra `abrir_chamado` do modelo diz qual resposta é problema.
import type { ModeloVigente } from './checklist-modelos.repositorio';

export interface ChamadoDaResposta {
  categoria: string;
  descricao: string;
}

type Resposta = { item: string; valor: string | number | boolean };

/** 'sim' | 'nao' a partir do que veio (aceita boolean e "Sim"/"Não"). */
export function simOuNao(valor: Resposta['valor']): 'sim' | 'nao' | null {
  if (typeof valor === 'boolean') return valor ? 'sim' : 'nao';
  const v = String(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (v === 'sim' || v === 's') return 'sim';
  if (v === 'nao' || v === 'n') return 'nao';
  return null;
}

export function chamadosDasRespostas(
  modelo: Pick<ModeloVigente, 'perguntas'>,
  respostas: Resposta[],
): ChamadoDaResposta[] {
  const chamados: ChamadoDaResposta[] = [];
  for (const p of modelo.perguntas) {
    if (!p.abreChamado || !p.categoriaChamado) continue;
    const r = respostas.find((x) => x.item === p.codigo);
    const valor = r ? simOuNao(r.valor) : null;
    if (valor !== p.problemaQuando) continue;
    chamados.push({
      categoria: p.categoriaChamado,
      descricao: `${p.rotulo.replace(/\?\s*$/, '').trim()}. Resposta: ${valor === 'sim' ? 'Sim' : 'Não'}.`,
    });
  }
  return chamados;
}

const POSICOES_POR_CATEGORIA: Record<string, string[]> = {
  Lataria: ['lateral_esquerda', 'lateral_direita'],
  'Luz de alerta': ['painel_hodometro'],
  Pneu: ['frente'],
};

/** Foto mais relevante para o chamado (null = vai sem foto). */
export function fotoDoChamado<F extends { posicao: string }>(
  categoria: string,
  fotos: F[],
): F | null {
  for (const posicao of POSICOES_POR_CATEGORIA[categoria] ?? []) {
    const foto = fotos.find((f) => f.posicao === posicao);
    if (foto) return foto;
  }
  return null;
}
