// Decisão da validação de uma foto do checklist (função pura). O Rekognition não distingue
// com segurança frente, traseira e laterais: só reprova o que dá para afirmar; o resto vira
// alerta e a gestão confere (R10).
import {
  LIMIARES,
  normalizarTextoPlaca,
  posicaoExterna,
  posicaoPainel,
  type Leitura,
} from './interpretar-analise';

export type CodigoReprovacao =
  'sem_veiculo' | 'sem_painel' | 'ilegivel' | 'placa_diferente' | 'foto_repetida';
export type CodigoAlerta =
  | 'pouca_luz'
  | 'placa_nao_lida'
  | 'km_nao_lido'
  | 'km_menor'
  | 'km_divergente'
  | 'salto_km'
  /** Pré-validação reprovada e o condutor usou a foto assim mesmo (#86). */
  | 'usada_reprovada';

export interface Motivo {
  codigo: CodigoReprovacao | CodigoAlerta;
  mensagem: string;
}

export interface Qualidade {
  brilho: number;
  nitidez: number;
  contraste: number;
}

export interface EntradaDecisao {
  leitura: Leitura;
  qualidade: Qualidade;
  posicao: string;
  placaVeiculo: string | null;
  kmInformado: number | null;
  kmAnterior: number | null;
  /** Mesmo SHA-256 de outra foto deste checklist ou do checklist anterior do veículo. */
  repetida: boolean;
}

export interface DecisaoValidacao {
  situacao: 'aprovada' | 'alerta' | 'recusada';
  motivos: Motivo[];
}

const ALVO: Record<string, string> = {
  frente: 'a frente',
  traseira: 'a traseira',
  lateral_direita: 'a lateral direita',
  lateral_esquerda: 'a lateral esquerda',
};

const km = (n: number) => n.toLocaleString('pt-BR');

/** Reprovada se houver motivo de reprovação (só eles saem); senão alerta; senão aprovada. */
export function decidirValidacao(e: EntradaDecisao): DecisaoValidacao {
  const { leitura, qualidade, posicao } = e;
  const externa = posicaoExterna(posicao);
  const painel = posicaoPainel(posicao);

  const reprovacoes: Motivo[] = [];
  const ilegivel =
    qualidade.nitidez < LIMIARES.NITIDEZ_MINIMA || qualidade.brilho < LIMIARES.BRILHO_MINIMO;
  if (ilegivel) {
    reprovacoes.push({
      codigo: 'ilegivel',
      mensagem: 'A foto está ilegível (tremida, desfocada ou muito escura).',
    });
  }
  if (e.repetida) {
    reprovacoes.push({
      codigo: 'foto_repetida',
      mensagem: 'Esta foto é igual a outra já enviada. Tire uma foto nova.',
    });
  }
  if (externa && !leitura.veiculoPresente) {
    reprovacoes.push({
      codigo: 'sem_veiculo',
      mensagem: `A foto não mostra o veículo. Tire de novo mostrando ${ALVO[posicao]}.`,
    });
  }
  if (painel && !leitura.painelPresente) {
    reprovacoes.push({
      codigo: 'sem_painel',
      mensagem: 'A foto não mostra o painel com o hodômetro.',
    });
  }
  if (
    externa &&
    leitura.placaLida &&
    e.placaVeiculo &&
    leitura.placaLida !== normalizarTextoPlaca(e.placaVeiculo)
  ) {
    reprovacoes.push({
      codigo: 'placa_diferente',
      mensagem: 'A placa da foto não é a do veículo.',
    });
  }
  if (reprovacoes.length) return { situacao: 'recusada', motivos: reprovacoes };

  const alertas: Motivo[] = [];
  if (qualidade.brilho < LIMIARES.BRILHO_ALERTA) {
    alertas.push({ codigo: 'pouca_luz', mensagem: 'A foto está com pouca luz.' });
  }
  if ((posicao === 'frente' || posicao === 'traseira') && !leitura.placaLida) {
    alertas.push({ codigo: 'placa_nao_lida', mensagem: 'Não foi possível ler a placa na foto.' });
  }
  if (painel) {
    const lido = leitura.kmLido;
    if (lido == null) {
      alertas.push({ codigo: 'km_nao_lido', mensagem: 'Não foi possível ler o km no hodômetro.' });
    } else {
      if (e.kmAnterior != null && lido < e.kmAnterior) {
        alertas.push({
          codigo: 'km_menor',
          mensagem: `Km lido ${km(lido)} é menor que o último registrado (${km(e.kmAnterior)}). O km não pode diminuir.`,
        });
      }
      if (
        e.kmInformado != null &&
        Math.abs(lido - e.kmInformado) > LIMIARES.KM_DIVERGENCIA_MAXIMA
      ) {
        alertas.push({
          codigo: 'km_divergente',
          mensagem: `Km lido ${km(lido)} diverge do informado (${km(e.kmInformado)}).`,
        });
      }
      if (e.kmAnterior != null && lido - e.kmAnterior > LIMIARES.SALTO_KM_MAXIMO) {
        alertas.push({
          codigo: 'salto_km',
          mensagem: `Km lido ${km(lido)} passa mais de ${km(LIMIARES.SALTO_KM_MAXIMO)} km do último registrado (${km(e.kmAnterior)}).`,
        });
      }
    }
  }
  return alertas.length
    ? { situacao: 'alerta', motivos: alertas }
    : { situacao: 'aprovada', motivos: [] };
}
