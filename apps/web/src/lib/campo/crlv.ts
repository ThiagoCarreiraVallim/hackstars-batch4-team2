// CRLV do veículo no /campo (crlvCard e modalCrlv). Liberado = documento com arquivo enviado
// e revisão diferente de "recusado". "Vence em breve" segue a regra de vencimentos (30 dias).
import { situacaoVencimento } from '@frota/domain';
import type { CampoApi, DocumentoCampo, VeiculoCampo } from './api';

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
  /** Download do arquivo, se a API expuser (rota da #49). */
  url: string | null;
  simulado: boolean;
}

export type Crlv = { liberado: true; dados: CrlvDados } | { liberado: false };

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

export const liberado = (d: DocumentoCampo) => d.enviado && d.revisao !== 'recusado';

export function montarCrlv(
  documentos: DocumentoCampo[],
  veiculo: Pick<VeiculoCampo, 'placa' | 'modelo' | 'combustivel' | 'contrato'>,
  agora: Date,
): Crlv {
  const doc = documentos
    .filter((d) => d.tipo === 'crlv' && liberado(d))
    .sort((a, b) => (b.vencimento ?? '').localeCompare(a.vencimento ?? ''))[0];
  if (!doc) return { liberado: false };
  const ano = doc.descricao?.match(/\b(19|20)\d{2}\b/)?.[0] ?? doc.vencimento?.slice(0, 4);
  return {
    liberado: true,
    dados: {
      documentoId: doc.id,
      placa: doc.placa ?? veiculo.placa,
      modelo: veiculo.modelo,
      combustivel: veiculo.combustivel ? COMBUSTIVEL[veiculo.combustivel]! : 'não informado',
      propriedade: veiculo.contrato === 'proprio' ? 'Frota própria' : 'Locadora',
      exercicio: ano ?? 'não informado',
      validade: doc.vencimento ? formatarDiaIso(doc.vencimento) : 'não informada',
      pilula: pilulaCrlv(doc.vencimento, agora),
      url: doc.url,
      simulado: doc.simulado,
    },
  };
}

export async function carregarCrlv(
  api: Pick<CampoApi, 'documentos'>,
  veiculo: Pick<VeiculoCampo, 'id' | 'placa' | 'modelo' | 'combustivel' | 'contrato'>,
  agora: Date,
): Promise<Crlv> {
  return montarCrlv(await api.documentos(veiculo.id, 'crlv'), veiculo, agora);
}
