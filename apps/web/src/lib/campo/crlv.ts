// CRLV do veículo no /campo (crlvCard e modalCrlv). A regra é a da ficha (#49): a API
// (GET /veiculos/:id/crlv) só devolve o CRLV ao condutor vinculado e com o CRLV liberado pela
// gestão; senão, 404. Liberado aqui = API devolveu, `liberado` ligado e há arquivo. "Vence em
// breve" segue a regra de vencimentos (30 dias).
import { situacaoVencimento } from '@frota/domain';
import type { CampoApi, CrlvCampo, VeiculoCampo } from './api';

export type PilulaCrlv = { rotulo: string; tom: 'ok' | 'atencao' | 'critico' };

export interface CrlvDados {
  documentoId: string;
  placa: string;
  modelo: string;
  combustivel: string;
  propriedade: string;
  exercicio: string;
  validade: string;
  pilula: PilulaCrlv;
  /** "Baixar CRLV": Route Handler da web que repassa `GET /veiculos/:id/crlv/arquivo`. */
  url: string;
  simulado: boolean;
}

export type Crlv = { liberado: true; dados: CrlvDados } | { liberado: false };

type VeiculoCrlv = Pick<
  VeiculoCampo,
  'id' | 'placa' | 'modelo' | 'combustivel' | 'contrato' | 'simulado'
>;

const COMBUSTIVEL: Record<string, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  flex: 'Flex (gasolina e etanol)',
};

const diaUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Coluna `date` (AAAA-MM-DD) → "dd/mm/aaaa", sem fuso (o dia é do calendário). */
export const formatarDiaIso = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function pilulaCrlv(vencimento: string | null, agora: Date): PilulaCrlv {
  const s = situacaoVencimento(vencimento ? diaUtc(vencimento) : null, agora);
  if (s.situacao === 'vencido') return { rotulo: 'Vencido', tom: 'critico' };
  if (s.situacao === 'vencendo') return { rotulo: 'Vence em breve', tom: 'atencao' };
  return { rotulo: 'Em dia', tom: 'ok' };
}

/** Rota da web que baixa o CRLV (a API confere vínculo e liberação e audita o download). */
export const urlBaixarCrlv = (veiculoId: string) =>
  `/veiculos/${encodeURIComponent(veiculoId)}/crlv`;

export function montarCrlv(crlv: CrlvCampo | null, veiculo: VeiculoCrlv, agora: Date): Crlv {
  if (!crlv || !crlv.liberado || !crlv.sha256) return { liberado: false };
  const ano = crlv.exercicio?.match(/\b(19|20)\d{2}\b/)?.[0] ?? crlv.vencimento?.slice(0, 4);
  return {
    liberado: true,
    dados: {
      documentoId: crlv.documentoId,
      placa: veiculo.placa,
      modelo: veiculo.modelo,
      combustivel: veiculo.combustivel ? COMBUSTIVEL[veiculo.combustivel]! : 'não informado',
      propriedade: veiculo.contrato === 'proprio' ? 'Frota própria' : 'Locadora',
      exercicio: ano ?? 'não informado',
      validade: crlv.vencimento ? formatarDiaIso(crlv.vencimento) : 'não informada',
      pilula: pilulaCrlv(crlv.vencimento, agora),
      url: urlBaixarCrlv(veiculo.id),
      simulado: veiculo.simulado,
    },
  };
}

export async function carregarCrlv(
  api: Pick<CampoApi, 'crlv'>,
  veiculo: VeiculoCrlv,
  agora: Date,
): Promise<Crlv> {
  return montarCrlv(await api.crlv(veiculo.id), veiculo, agora);
}
