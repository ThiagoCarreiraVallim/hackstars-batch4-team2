// Máquina de estados da câmera em tela cheia (#86), pura para testar sem DOM:
// camera → analisando → aprovada | reprovada | indefinida → próxima foto (ou concluida).
// Aprovada e indefinida aceitam a foto na hora; reprovada pede "Tirar de novo" e, a partir da
// 2ª tentativa, libera "Usar assim mesmo" (a gestão confere).
import type { ModeloCampo } from './api';
import type { PreValidacao } from './pre-validacao';
import type { FotoCapturada } from './rascunho';

export type FaseCaptura =
  'camera' | 'analisando' | 'aprovada' | 'reprovada' | 'indefinida' | 'concluida';

export interface EstadoCaptura {
  posicoes: string[];
  indice: number;
  fase: FaseCaptura;
  /** Fotos aceitas, por posição (com o resultado da pré-validação). */
  fotos: Record<string, FotoCapturada>;
  /** Foto congelada na tela enquanto analisa ou mostra o resultado. */
  previa: FotoCapturada | null;
  resultado: PreValidacao | null;
  tentativas: Record<string, number>;
  /** Pré-validações reprovadas nesta sessão da câmera. */
  reprovadas: number;
}

export type EventoCaptura =
  | { tipo: 'capturou'; foto: FotoCapturada }
  | { tipo: 'analisou'; sha256: string; resultado: PreValidacao }
  | { tipo: 'tirar_de_novo' }
  | { tipo: 'usar_assim_mesmo' }
  | { tipo: 'avancar' }
  | { tipo: 'abrir'; indice: number };

/** "Usar assim mesmo" só aparece a partir desta tentativa. */
export const TENTATIVA_USAR_ASSIM_MESMO = 2;
/** Tempo do selo "Foto aprovada" antes da próxima foto. */
export const ESPERA_APROVADA_MS = 1000;
/** Tempo do "Vamos conferir depois" antes da próxima foto. */
export const ESPERA_INDEFINIDA_MS = 1600;

export function iniciarCaptura(
  posicoes: string[],
  fotos: Record<string, FotoCapturada> = {},
  indice?: number,
): EstadoCaptura {
  const primeiraFaltando = posicoes.findIndex((p) => !fotos[p]);
  return {
    posicoes,
    indice: indice ?? (primeiraFaltando >= 0 ? primeiraFaltando : 0),
    fase: 'camera',
    fotos,
    previa: null,
    resultado: null,
    tentativas: {},
    reprovadas: 0,
  };
}

export const posicaoAtual = (e: EstadoCaptura) => e.posicoes[e.indice]!;

export const podeUsarAssimMesmo = (e: EstadoCaptura) =>
  e.fase === 'reprovada' && (e.tentativas[posicaoAtual(e)] ?? 0) >= TENTATIVA_USAR_ASSIM_MESMO;

/** Próxima posição sem foto (depois da atual, depois do começo); null = todas tiradas. */
export function proximaFaltando(e: Pick<EstadoCaptura, 'posicoes' | 'indice' | 'fotos'>) {
  const n = e.posicoes.length;
  for (let passo = 1; passo <= n; passo++) {
    const i = (e.indice + passo) % n;
    if (!e.fotos[e.posicoes[i]!]) return i;
  }
  return null;
}

const aceitar = (e: EstadoCaptura, foto: FotoCapturada): EstadoCaptura => ({
  ...e,
  fotos: { ...e.fotos, [foto.posicao]: foto },
});

const avancar = (e: EstadoCaptura): EstadoCaptura => {
  const proxima = proximaFaltando(e);
  const limpo = { ...e, previa: null, resultado: null };
  return proxima == null
    ? { ...limpo, fase: 'concluida' }
    : { ...limpo, indice: proxima, fase: 'camera' };
};

export function reduzirCaptura(e: EstadoCaptura, ev: EventoCaptura): EstadoCaptura {
  switch (ev.tipo) {
    case 'capturou': {
      if (e.fase !== 'camera') return e;
      const posicao = posicaoAtual(e);
      return {
        ...e,
        fase: 'analisando',
        previa: { ...ev.foto, posicao },
        resultado: null,
        tentativas: { ...e.tentativas, [posicao]: (e.tentativas[posicao] ?? 0) + 1 },
      };
    }
    case 'analisou': {
      // resultado atrasado de outra foto: ignora
      if (e.fase !== 'analisando' || !e.previa || e.previa.sha256 !== ev.sha256) return e;
      const r = ev.resultado;
      const foto: FotoCapturada = {
        ...e.previa,
        validacao: { situacao: r.situacao, token: r.token },
      };
      if (r.situacao === 'reprovada') {
        return {
          ...e,
          fase: 'reprovada',
          previa: foto,
          resultado: r,
          reprovadas: e.reprovadas + 1,
        };
      }
      return { ...aceitar(e, foto), fase: r.situacao, previa: foto, resultado: r };
    }
    case 'tirar_de_novo':
      if (e.fase !== 'reprovada' && e.fase !== 'indefinida' && e.fase !== 'aprovada') return e;
      return { ...e, fase: 'camera', previa: null, resultado: null };
    case 'usar_assim_mesmo': {
      if (!podeUsarAssimMesmo(e) || !e.previa) return e;
      const foto: FotoCapturada = {
        ...e.previa,
        validacao: {
          situacao: 'reprovada',
          token: e.previa.validacao?.token ?? null,
          usadaAssimMesmo: true,
        },
      };
      return avancar(aceitar(e, foto));
    }
    case 'avancar':
      return e.fase === 'aprovada' || e.fase === 'indefinida' ? avancar(e) : e;
    case 'abrir':
      if (e.fase === 'analisando' || ev.indice < 0 || ev.indice >= e.posicoes.length) return e;
      return { ...e, indice: ev.indice, fase: 'camera', previa: null, resultado: null };
  }
}

export type StatusMiniatura = 'aprovada' | 'atencao' | 'conferir' | 'vazia';

/** ✓ aprovada, ⚠ reprovada (usada assim mesmo), relógio = conferir depois. */
export function statusMiniatura(foto: FotoCapturada | undefined): StatusMiniatura {
  if (!foto) return 'vazia';
  const s = foto.validacao?.situacao;
  if (s === 'aprovada') return 'aprovada';
  if (s === 'reprovada') return 'atencao';
  return 'conferir';
}

/** "5 de 5 fotos aprovadas", com as que ficam para conferir e as que faltam. */
export function resumoFotos(
  fotos: Record<string, FotoCapturada>,
  modelo: Pick<ModeloCampo, 'fotos'>,
): string {
  const total = modelo.fotos.length;
  const status = modelo.fotos.map((f) => statusMiniatura(fotos[f.posicao]));
  const aprovadas = status.filter((s) => s === 'aprovada').length;
  const conferir = status.filter((s) => s === 'conferir' || s === 'atencao').length;
  const faltam = status.filter((s) => s === 'vazia').length;
  const partes = [`${aprovadas} de ${total} ${total === 1 ? 'foto aprovada' : 'fotos aprovadas'}`];
  if (conferir) partes.push(`${conferir} para conferir depois`);
  if (faltam) partes.push(faltam === 1 ? 'falta 1' : `faltam ${faltam}`);
  return partes.join(' · ');
}

export type Moldura = 'veiculo' | 'placa' | 'painel' | 'pneu' | 'livre';

/** Moldura-guia pela posição da foto exigida do modelo. */
export function molduraDaFoto(posicao: string): Moldura {
  if (/painel|hodometro|odometro/.test(posicao)) return 'painel';
  if (/pneu|roda|estepe/.test(posicao)) return 'pneu';
  if (/placa/.test(posicao)) return 'placa';
  if (/frente|traseira|lateral/.test(posicao)) return 'veiculo';
  return 'livre';
}

/** Restrições do getUserMedia: câmera traseira, até 1920 px. */
export const RESTRICOES_CAMERA: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920, max: 1920 },
    height: { ideal: 1080, max: 1920 },
  },
};
