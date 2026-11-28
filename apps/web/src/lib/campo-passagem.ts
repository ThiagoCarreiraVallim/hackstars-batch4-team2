// Fluxo "peguei / devolvi / passar" do /campo (M5) por URL, sem JS no cliente.
// ?modo=peguei|devolvi|passar&etapa=quem|fotos|assinaturas|feito&quem=id&fotos=n&...
import { etapasPassagem, type ModoPassagem, type Passagem } from './dados/operacao';

export interface EstadoPassagem {
  modo: ModoPassagem;
  etapa: string;
  quem: string;
  fotos: number;
  combustivel: string;
  dano: 'sim' | 'nao';
  assinou: number;
}

const MODOS: ModoPassagem[] = ['peguei', 'devolvi', 'passar'];

const inteiro = (v: string | undefined, min: number, max: number, padrao: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : padrao;
};

/** Lê a URL. Padrão: "peguei" na etapa de fotos. Quem não pode dirigir nunca é escolhido. */
export function lerPassagem(
  q: Record<string, string | undefined>,
  p: Pick<Passagem, 'candidatos' | 'fotos' | 'combustivel'>,
): EstadoPassagem {
  const modo = MODOS.find((m) => m === q.modo) ?? 'peguei';
  const etapas = etapasPassagem(modo).map((e) => e.id);
  const etapa = q.etapa === 'feito' || etapas.includes(q.etapa ?? '') ? q.etapa! : etapas[0]!;
  const podem = p.candidatos.filter((c) => c.podeReceber);
  const quem = podem.find((c) => c.id === q.quem)?.id ?? podem[0]!.id;
  return {
    modo,
    etapa,
    quem,
    fotos: inteiro(q.fotos, 0, p.fotos.length, 0),
    combustivel: p.combustivel.includes(q.combustivel ?? '') ? q.combustivel! : '1/2',
    dano: q.dano === 'sim' ? 'sim' : 'nao',
    assinou: inteiro(q.assinou, 0, modo === 'passar' ? 2 : 1, 0),
  };
}

export function urlPassagem(e: Partial<EstadoPassagem> & { modo: ModoPassagem }): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(e)) if (v !== undefined && v !== '') q.set(k, String(v));
  return `/campo/passagem?${q}`;
}
