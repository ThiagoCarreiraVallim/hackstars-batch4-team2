// Aba Postos do /campo: qual combustível o veículo usa, quais os 3 postos mais baratos da
// cidade da filial, se o etanol compensa no flex (regra dos 70 %), link de rota no Google
// Maps e distância calculada no aparelho (a posição do condutor não sai do navegador, R6).
import type { COMBUSTIVEIS, PRODUTOS_POSTO } from '@frota/domain';
import type { CampoApi, PostoCampo } from './api';

export type ProdutoPosto = (typeof PRODUTOS_POSTO)[number];
export type Combustivel = (typeof COMBUSTIVEIS)[number];

export const ROTULOS_PRODUTO: Record<ProdutoPosto, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  diesel_s10: 'Diesel S10',
};

/** Nome do combustível no meio da frase ("preço para etanol em ..."). */
export const NOMES_COMBUSTIVEL: Record<Combustivel, string> = {
  gasolina: 'gasolina',
  etanol: 'etanol',
  diesel: 'diesel',
  flex: 'gasolina ou etanol',
};

/** Etanol compensa até 70 % do preço da gasolina. */
export const LIMITE_ETANOL = 0.7;
export const POSTOS_RECOMENDADOS = 3;
export const BUSCA_POSTOS_PERTO =
  'https://www.google.com/maps/search/?api=1&query=posto%20de%20combust%C3%ADvel';

export interface PrecoPosto {
  preco: number;
  atualizadoEm: Date;
}

export interface PostoRecomendado extends PrecoPosto {
  posto: PostoCampo;
}

export interface Comparacao {
  /** Produto que compensa. */
  vence: 'etanol' | 'gasolina';
  /** Preço do etanol em % do da gasolina (inteiro). */
  percentual: number;
}

export interface Recomendacao {
  produto: ProdutoPosto;
  combustivel: Combustivel;
  postos: PostoRecomendado[];
  comparacao: Comparacao | null;
}

/** Preço do posto para o produto: o mais recente (edição manual mais nova vale). */
export function precoDoProduto(posto: PostoCampo, produto: ProdutoPosto): PrecoPosto | null {
  let melhor: PrecoPosto | null = null;
  for (const p of posto.precos) {
    if (p.produto !== produto) continue;
    if (!melhor || p.atualizadoEm > melhor.atualizadoEm)
      melhor = { preco: p.preco, atualizadoEm: p.atualizadoEm };
  }
  return melhor;
}

/** Os mais baratos com preço para o produto (a API já filtra; aqui garante a ordem). */
export function maisBaratos(
  postos: PostoCampo[],
  produto: ProdutoPosto,
  limite = POSTOS_RECOMENDADOS,
): PostoRecomendado[] {
  return postos
    .flatMap((posto) => {
      const p = precoDoProduto(posto, produto);
      return p ? [{ posto, ...p }] : [];
    })
    .sort((a, b) => a.preco - b.preco)
    .slice(0, limite);
}

/** Etanol vs. gasolina pelo mais barato de cada um; null quando falta um dos dois. */
export function compararFlex(
  etanol: PostoRecomendado[],
  gasolina: PostoRecomendado[],
): Comparacao | null {
  const e = etanol[0]?.preco;
  const g = gasolina[0]?.preco;
  if (e === undefined || g === undefined || g <= 0) return null;
  const razao = e / g;
  return {
    vence: razao <= LIMITE_ETANOL + 1e-9 ? 'etanol' : 'gasolina',
    percentual: Math.round(razao * 100),
  };
}

export function textoComparacao(c: Comparacao): string {
  return c.vence === 'etanol'
    ? `Etanol compensa: ${c.percentual} % do preço da gasolina.`
    : `Gasolina compensa: o etanol está a ${c.percentual} % do preço da gasolina.`;
}

type ApiPostos = Pick<CampoApi, 'postos'>;

async function buscar(
  api: ApiPostos,
  cidade: string | null,
  produto: ProdutoPosto,
): Promise<PostoRecomendado[]> {
  const postos = await api.postos({
    cidade: cidade ?? undefined,
    produto,
    limite: POSTOS_RECOMENDADOS,
  });
  return maisBaratos(postos, produto);
}

/** Postos recomendados para o combustível do veículo (sem combustível: gasolina). */
export async function buscarRecomendacao(
  api: ApiPostos,
  { cidade, combustivel }: { cidade: string | null; combustivel: Combustivel | null },
): Promise<Recomendacao> {
  const c = combustivel ?? 'gasolina';
  if (c === 'flex') {
    const [gasolina, etanol] = await Promise.all([
      buscar(api, cidade, 'gasolina'),
      buscar(api, cidade, 'etanol'),
    ]);
    const comparacao = compararFlex(etanol, gasolina);
    const usaEtanol =
      comparacao?.vence === 'etanol' || (gasolina.length === 0 && etanol.length > 0);
    return {
      produto: usaEtanol ? 'etanol' : 'gasolina',
      combustivel: c,
      postos: usaEtanol ? etanol : gasolina,
      comparacao,
    };
  }
  if (c === 'diesel') {
    const s10 = await buscar(api, cidade, 'diesel_s10');
    if (s10.length > 0)
      return { produto: 'diesel_s10', combustivel: c, postos: s10, comparacao: null };
    return {
      produto: 'diesel',
      combustivel: c,
      postos: await buscar(api, cidade, 'diesel'),
      comparacao: null,
    };
  }
  return { produto: c, combustivel: c, postos: await buscar(api, cidade, c), comparacao: null };
}

/** "Av. Exemplo, 100, Centro"; null sem endereço nem bairro. */
export function enderecoDoPosto(posto: Pick<PostoCampo, 'endereco' | 'bairro'>): string | null {
  const partes = [posto.endereco, posto.bairro].filter((p): p is string => !!p?.trim());
  return partes.length > 0 ? partes.join(', ') : null;
}

const ROTA = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=';

/** Rota no Google Maps: por coordenada quando há; senão, pelo nome e endereço. */
export function urlRota(posto: PostoCampo): string {
  if (posto.latitude !== null && posto.longitude !== null)
    return `${ROTA}${posto.latitude},${posto.longitude}`;
  const local = [posto.cidade, posto.uf].filter(Boolean).join(' - ');
  const texto = [posto.nome, posto.endereco, local].filter(Boolean).join(', ');
  return `${ROTA}${encodeURIComponent(texto)}`;
}

export interface Coordenada {
  latitude: number;
  longitude: number;
}

const RAIO_TERRA_KM = 6371;
const rad = (graus: number) => (graus * Math.PI) / 180;

/** Distância em linha reta (haversine), em km. */
export function distanciaKm(a: Coordenada, b: Coordenada): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * RAIO_TERRA_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const umaCasa = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** "a 1,2 km"; null sem a posição do condutor ou sem a coordenada do posto. */
export function textoDistancia(
  origem: Coordenada | null,
  destino: { latitude: number | null; longitude: number | null },
): string | null {
  if (!origem || destino.latitude === null || destino.longitude === null) return null;
  const km = distanciaKm(origem, { latitude: destino.latitude, longitude: destino.longitude });
  return `a ${umaCasa.format(km)} km`;
}
