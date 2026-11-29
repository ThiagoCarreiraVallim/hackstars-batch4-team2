// Dashboard de exemplo (#107), com dados simulados no formato da API e já lido pelo zod.
import type { DadosWidget } from '@frota/domain';
import { METRIC, BARS } from '../../assistente/__fixtures__/chat';
import type { Dashboard, Widget } from '../api';

export const UUID_DASHBOARD = '7a000000-0000-4000-8000-0000000000b1';
export const UUID_W1 = '7a000000-0000-4000-8000-0000000000c1';
export const UUID_W2 = '7a000000-0000-4000-8000-0000000000c2';
export const UUID_W3 = '7a000000-0000-4000-8000-0000000000c3';

export const W_GASTO: Widget = {
  id: UUID_W1,
  dashboardId: UUID_DASHBOARD,
  ferramenta: 'economia_combustivel',
  argumentos: { de: '2026-10', ate: '2026-10' },
  kind: 'metric',
  titulo: 'Diesel do mês',
  posicao: { x: 0, y: 0, w: 3, h: 4 },
  visual: null,
};

export const W_BLOQUEIOS: Widget = {
  id: UUID_W2,
  dashboardId: UUID_DASHBOARD,
  ferramenta: 'bloqueios_por_periodo',
  argumentos: { agrupar: 'filial' },
  kind: 'bars',
  titulo: 'Bloqueios por unidade',
  posicao: { x: 3, y: 0, w: 9, h: 9 },
  visual: 'donut',
};

export const W_RANKING: Widget = {
  id: UUID_W3,
  dashboardId: UUID_DASHBOARD,
  ferramenta: 'ranking_filiais',
  argumentos: {},
  kind: 'report',
  titulo: 'Ranking',
  posicao: { x: 0, y: 9, w: 12, h: 6 },
  visual: null,
};

export const DASHBOARD: Dashboard = {
  id: UUID_DASHBOARD,
  nome: 'Semana da filial',
  compartilhadoCom: [],
  layout: { versao: 1, colunas: 12, alturaLinha: 40 },
  proprio: true,
  atualizadoEm: '2026-11-20T15:00:00.000Z',
  widgets: [W_GASTO, W_BLOQUEIOS, W_RANKING],
};

export const DADOS: DadosWidget[] = [
  { id: UUID_W1, ok: true, artefato: METRIC },
  { id: UUID_W2, ok: true, artefato: BARS },
  {
    id: UUID_W3,
    ok: false,
    erro: { categoria: 'UNAUTHORIZED', mensagem: 'Consulta fora do seu perfil.' },
  },
];

/** O mesmo dashboard como a API manda (snake_case). */
export const DASHBOARD_API = {
  id: UUID_DASHBOARD,
  usuario_id: 'nunca-vem',
  nome: 'Semana da filial',
  compartilhado_com: ['diretoria', 'condutor'],
  layout: { versao: 1, colunas: 12, altura_linha: 40 },
  proprio: true,
  criado_em: '2026-11-01T10:00:00.000Z',
  atualizado_em: '2026-11-20T15:00:00.000Z',
  widgets: [
    {
      id: UUID_W1,
      dashboard_id: UUID_DASHBOARD,
      ferramenta: 'economia_combustivel',
      argumentos: { de: '2026-10', ate: '2026-10' },
      kind: 'metric',
      titulo: 'Diesel do mês',
      posicao: { x: 0, y: 0, w: 3, h: 4 },
      visual: null,
      criado_em: '2026-11-01T10:00:00.000Z',
      atualizado_em: '2026-11-01T10:00:00.000Z',
    },
  ],
};
