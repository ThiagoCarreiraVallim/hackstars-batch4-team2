// Pré-validação de uma foto logo depois da captura (issue #86). Funções puras: os textos curtos
// para o condutor e o token assinado que leva o resultado até o envio final. As regras são as
// mesmas do worker (interpretar-analise + decidir-validacao); aqui só muda a apresentação.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { DecisaoValidacao, Motivo, Qualidade } from './decidir-validacao';
import { LIMIARES, type Leitura } from './interpretar-analise';

/** O token vale 30 min depois da análise. */
export const VALIDADE_TOKEN_MS = 30 * 60_000;
/** Limite do Rekognition na pré-validação: passou disso, `indefinida`. */
export const TIMEOUT_PRE_VALIDACAO_MS = 8_000;
/** Chamadas por usuário por minuto. */
export const LIMITE_POR_MINUTO = 30;

export type SituacaoPreValidacao = 'aprovada' | 'reprovada' | 'indefinida';

export interface ResultadoPreValidacao {
  situacao: SituacaoPreValidacao;
  motivo: string | null;
  dicas: string[];
  validacaoToken: string | null;
}

export const TEXTO_IA_DESLIGADA = 'Validação automática desligada';
export const TEXTO_SEM_ANALISE = 'Não deu para analisar agora. Vamos conferir depois.';
export const TEXTO_LIMITE = 'Muitas fotos em pouco tempo. Espere um minuto e tente de novo.';

export const indefinida = (motivo: string): ResultadoPreValidacao => ({
  situacao: 'indefinida',
  motivo,
  dicas: [],
  validacaoToken: null,
});

const ENQUADRE: Record<string, string> = {
  frente: 'Enquadre a frente inteira, com a placa.',
  traseira: 'Enquadre a traseira inteira, com a placa.',
  lateral_direita: 'Afaste-se e mostre a lateral direita inteira.',
  lateral_esquerda: 'Afaste-se e mostre a lateral esquerda inteira.',
};

/** Motivo e dica de cada código, em frases curtas para quem dirige. */
function texto(m: Motivo, posicao: string, q: Qualidade): { motivo: string; dica: string } {
  switch (m.codigo) {
    case 'ilegivel':
      return q.brilho < LIMIARES.BRILHO_MINIMO
        ? { motivo: 'Foto escura.', dica: 'Acenda a luz ou chegue mais perto.' }
        : {
            motivo: 'Foto tremida ou sem foco.',
            dica: 'Segure o celular firme e espere a imagem ficar nítida.',
          };
    case 'sem_veiculo':
      return {
        motivo: 'O veículo não apareceu na foto.',
        dica: ENQUADRE[posicao] ?? 'Mostre o veículo inteiro dentro da moldura.',
      };
    case 'sem_painel':
      return {
        motivo: 'O painel não apareceu.',
        dica: 'Ligue o veículo e mostre o painel com o km.',
      };
    case 'placa_diferente':
      return {
        motivo: 'A placa não é a deste veículo.',
        dica: 'Confira se é o veículo certo e tire de novo.',
      };
    case 'foto_repetida':
      return { motivo: 'Esta foto é igual a uma já enviada.', dica: 'Tire uma foto nova, agora.' };
    case 'pouca_luz':
      return { motivo: 'Pouca luz.', dica: 'Se der, procure um lugar mais claro.' };
    case 'placa_nao_lida':
      return {
        motivo: 'A placa não apareceu.',
        dica: `A placa não apareceu. ${ENQUADRE[posicao] ?? 'Enquadre a placa.'}`,
      };
    case 'km_nao_lido':
      return { motivo: 'Não deu para ler o km.', dica: 'Confira se o km aparece no painel.' };
    default:
      return { motivo: m.mensagem, dica: 'Confira o km no painel.' };
  }
}

/** Resposta para o condutor: reprovada mostra o 1º motivo; aprovada só leva dicas (alertas). */
export function textosParaCondutor(
  decisao: DecisaoValidacao,
  posicao: string,
  qualidade: Qualidade,
): Pick<ResultadoPreValidacao, 'situacao' | 'motivo' | 'dicas'> {
  const textos = decisao.motivos.map((m) => texto(m, posicao, qualidade));
  const dicas = [...new Set(textos.map((t) => t.dica))].slice(0, 3);
  if (decisao.situacao === 'recusada') {
    return { situacao: 'reprovada', motivo: textos[0]?.motivo ?? null, dicas };
  }
  return { situacao: 'aprovada', motivo: null, dicas };
}

const de0a100 = z.number().min(0).max(100);

export const conteudoTokenSchema = z.object({
  v: z.literal(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  posicao: z.string().min(1).max(50),
  situacao: z.enum(['aprovada', 'alerta', 'recusada']),
  leitura: z.object({
    veiculoPresente: z.boolean(),
    painelPresente: z.boolean(),
    placaLida: z.string().max(20).nullable(),
    kmLido: z.number().int().nonnegative().nullable(),
  }),
  qualidade: z.object({ brilho: de0a100, nitidez: de0a100, contraste: de0a100 }),
  rotulos: z.array(z.object({ nome: z.string(), confianca: de0a100 })).max(30),
  /** Validade (epoch em ms). */
  exp: z.number().int(),
});
export type ConteudoToken = z.output<typeof conteudoTokenSchema>;

/** Chave HMAC própria, derivada do segredo (não usa o segredo direto). */
export const chaveDoToken = (segredo: string) =>
  createHmac('sha256', segredo).update('frota:pre-validacao-foto:v1').digest();

const assinar = (dados: string, chave: Buffer) =>
  createHmac('sha256', chave).update(dados).digest('base64url');

/** Token `<conteúdo base64url>.<HMAC base64url>` com o sha256 da imagem e o resultado. */
export function assinarToken(
  conteudo: {
    sha256: string;
    posicao: string;
    situacao: DecisaoValidacao['situacao'];
    leitura: Leitura;
    qualidade: Qualidade;
    rotulos: { nome: string; confianca: number }[];
  },
  chave: Buffer,
  agora: Date,
): string {
  const corpo: ConteudoToken = {
    v: 1,
    ...conteudo,
    rotulos: conteudo.rotulos.slice(0, 30),
    exp: agora.getTime() + VALIDADE_TOKEN_MS,
  };
  const dados = Buffer.from(JSON.stringify(corpo)).toString('base64url');
  return `${dados}.${assinar(dados, chave)}`;
}

/** Conteúdo do token, ou null se a assinatura, a validade, o sha256 ou a posição não batem. */
export function verificarToken(
  token: string,
  chave: Buffer,
  esperado: { sha256: string; posicao: string },
  agora: Date,
): ConteudoToken | null {
  const [dados, assinatura, ...resto] = token.split('.');
  if (!dados || !assinatura || resto.length) return null;
  const certa = Buffer.from(assinar(dados, chave));
  const recebida = Buffer.from(assinatura);
  if (certa.length !== recebida.length || !timingSafeEqual(certa, recebida)) return null;
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(dados, 'base64url').toString());
  } catch {
    return null;
  }
  const r = conteudoTokenSchema.safeParse(json);
  if (!r.success) return null;
  if (r.data.exp < agora.getTime()) return null;
  if (r.data.sha256 !== esperado.sha256.toLowerCase() || r.data.posicao !== esperado.posicao) {
    return null;
  }
  return r.data;
}

export const MOTIVO_USADA_REPROVADA: Motivo = {
  codigo: 'usada_reprovada',
  mensagem: 'O condutor usou a foto mesmo reprovada na hora. A gestão vai conferir.',
};

/**
 * Decisão do envio final com o token. O condutor viu a reprovação e escolheu "Usar assim
 * mesmo": a foto vira alerta para a gestão conferir (R10). Reprovação nova (o contexto do
 * checklist mudou, ex.: foto repetida) continua reprovada.
 */
export function decisaoComToken(
  token: Pick<ConteudoToken, 'situacao'>,
  decisao: DecisaoValidacao,
): DecisaoValidacao {
  if (token.situacao !== 'recusada' || decisao.situacao !== 'recusada') return decisao;
  return { situacao: 'alerta', motivos: [MOTIVO_USADA_REPROVADA, ...decisao.motivos] };
}
