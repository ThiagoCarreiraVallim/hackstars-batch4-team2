// Fixtures do assistente: o SSE real gravado pelo agente (packages/domain/src/__fixtures__/
// chat-sse.txt), um corpo de stream em pedaços e um artefato de cada `kind`.
import { readFileSync } from 'node:fs';
import type { ArtefatoDe, EventoArtifact } from '@frota/domain';
import type { ConversaAssistente } from '../api';

export const FIXTURE_SSE = readFileSync(
  new URL('../../../../../../packages/domain/src/__fixtures__/chat-sse.txt', import.meta.url),
  'utf8',
);

/** A fixture tem três turnos (resposta com artefato, confirmação e erro). */
export function turnosDaFixture(): [string, string, string] {
  const partes = FIXTURE_SSE.split(/(?=event: start\n)/).filter((p) => p.trim());
  return partes as [string, string, string];
}

/** Corpo SSE cortado em pedaços de `tamanho` bytes (corta no meio de acento de propósito). */
export function corpoSse(texto: string, tamanho = 7): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(texto);
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(ctrl) {
      if (i >= bytes.length) {
        ctrl.close();
        return;
      }
      ctrl.enqueue(bytes.slice(i, i + tamanho));
      i += tamanho;
    },
  });
}

export const quadro = (evento: string, dados: unknown) =>
  `event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`;

export const UUID_CONVERSA = '0b6f9a52-6a8b-4a0e-9a6b-3c5d1f2e7a10';
export const UUID_EMPRESA = 'e0000000-0000-4000-8000-000000000001';
export const UUID_FILIAL = 'f0000000-0000-4000-8000-000000000001';
export const UUID_SETOR = 'd1000000-0000-4000-8000-000000000001';
export const UUID_VEICULO = 'a0000000-0000-4000-8000-000000000001';

const periodo = { from: '2026-10-01', to: '2026-10-31' };

export const METRIC: ArtefatoDe<'metric'> = {
  kind: 'metric',
  title: 'Gasto com diesel',
  period: periodo,
  value: 1234567,
  unit: 'centavos',
  change: { value: 12.5, unit: 'percentual', label: 'vs setembro' },
  compare: [{ label: 'Meta', value: 1000000, unit: 'centavos' }],
};

export const BARS: ArtefatoDe<'bars'> = {
  kind: 'bars',
  title: 'Gasto por unidade',
  period: periodo,
  unit: 'centavos',
  bars: [
    { label: 'Sinop', value: 500000 },
    { label: 'Sorriso', value: 250050 },
  ],
};

export const SERIES: ArtefatoDe<'series'> = {
  kind: 'series',
  title: 'Gasto mês a mês',
  unit: 'centavos',
  points: [
    { x: '2026-10', value: 300000 },
    { x: '2026-09', value: 200000 },
  ],
};

export const REPORT: ArtefatoDe<'report'> = {
  kind: 'report',
  title: 'Abastecimentos do mês',
  columns: [
    { key: 'placa', label: 'Placa' },
    { key: 'litros', label: 'Litros', unit: 'litros' },
    { key: 'valor', label: 'Valor', unit: 'centavos' },
  ],
  rows: [
    { placa: 'RQX1A23', litros: 50.5, valor: 30050 },
    { placa: 'QBX4F21', litros: 40, valor: 24000 },
  ],
  totals: { litros: 90.5, valor: 54050 },
  total: 10,
};

export const COMPARISON: ArtefatoDe<'comparison'> = {
  kind: 'comparison',
  title: 'Sinop x Sorriso',
  unit: 'centavos',
  items: [
    { label: 'Sinop', value: 100000 },
    { label: 'Sorriso', value: 125000, detail: '12 veículos' },
  ],
};

export const LIST: ArtefatoDe<'list'> = {
  kind: 'list',
  title: 'Veículos',
  items: [
    {
      id: UUID_VEICULO,
      title: 'RQX1A23',
      subtitle: 'Toyota Hilux · Sinop',
      status: 'Bloqueado',
      tone: 'critico',
      fields: [{ label: 'Km no mês', value: 1520, unit: 'km' }],
    },
    { title: 'QBX4F21', status: 'Liberado', tone: 'ok' },
  ],
  total: 5,
};

export const TIMELINE: ArtefatoDe<'timeline'> = {
  kind: 'timeline',
  title: 'Histórico do RQX1A23',
  events: [
    { at: '2026-10-01T12:00:00Z', type: 'bloqueio', text: 'Bloqueado por checklist' },
    { at: '2026-10-02T15:30:00Z', type: 'liberacao', text: 'Liberado pela gestão' },
  ],
};

export const FILE: ArtefatoDe<'file'> = {
  kind: 'file',
  title: 'Planilha de abastecimentos',
  url: 'https://arquivos.exemplo/relatorio.xlsx',
  name: 'abastecimentos-2026-10.xlsx',
  mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  size: 2048,
  expires: '2026-11-30T18:00:00Z',
};

export const TODOS = [METRIC, BARS, SERIES, REPORT, COMPARISON, LIST, TIMELINE, FILE] as const;

export const evento = (a: (typeof TODOS)[number], toolCallId = `call-${a.kind}`): EventoArtifact =>
  ({ toolCallId, ...a }) as EventoArtifact;

export const CONVERSA: ConversaAssistente = {
  id: UUID_CONVERSA,
  titulo: 'Gasto de diesel em outubro',
  criadoEm: '2026-11-01T10:00:00.000Z',
  atualizadoEm: '2026-11-01T10:05:00.000Z',
  mensagens: [
    { id: 'h1', papel: 'usuario', texto: 'quanto gastamos de diesel?', artefatos: [] },
    { id: 'h2', papel: 'assistente', texto: 'R$ 12.345,67.', artefatos: [evento(METRIC)] },
  ],
  pendente: null,
};
