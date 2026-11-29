// Respostas SINTÉTICAS da API (snake_case) para os testes de /configuracoes. Sem dado real.
import { modeloChecklistSchema, regraSchema, tanqueVeiculoSchema } from '../api';

export const REGRA_ID = '7b000000-0000-4000-8000-000000000001';
export const MODELO_ID = '7c000000-0000-4000-8000-000000000001';
export const VEICULO_ID = 'c1000000-0000-4000-8000-000000000005';

export const REGRA_API = {
  id: REGRA_ID,
  escopo: 'geral',
  filial_id: null,
  veiculo_id: null,
  hora_inicio: '05:00',
  hora_fim: '21:00',
  fuso_horario: 'America/Cuiaba',
  intervalo_minimo_min: 120,
  max_por_dia: 3,
  faixas_km_l: {
    gasolina: { min: 9, max: 13 },
    etanol: { min: 6, max: 12 },
    diesel: { min: 5, max: 13 },
  },
  ativo: true,
  versao: 4,
  atualizado_por: 'sub-g',
  atualizado_por_nome: 'Gestora Teste',
  simulado: true,
  criado_em: '2026-11-01T12:00:00.000Z',
  atualizado_em: '2026-11-28T14:01:00.000Z',
};

export const REGRA_FILIAL_API = {
  ...REGRA_API,
  id: '7b000000-0000-4000-8000-000000000002',
  escopo: 'filial',
  filial_id: 'f1000000-0000-4000-8000-000000000001',
  max_por_dia: 2,
  faixas_km_l: { diesel: { min: 4, max: 10 } },
  versao: 1,
};

export const TANQUE_API = {
  veiculo_id: VEICULO_ID,
  placa: 'TST1A23',
  marca: 'Fiat',
  modelo: 'Strada',
  capacidade_veiculo_l: null,
  capacidade_modelo_l: 58,
  capacidade_efetiva_l: 58,
};

export const MODELO_API = {
  id: MODELO_ID,
  codigo: 'c1-semanal',
  nome: 'Checklist semanal (C1)',
  versao: 3,
  atualizado_em: '2026-11-20T15:30:00.000Z',
  atualizado_por: 'seed',
  atualizado_por_nome: null,
  fotos: [
    {
      id: '7f000000-0000-4000-8000-000000000001',
      posicao: 'frente',
      rotulo: 'Frente',
      instrucao: 'Frente.',
      obrigatoria: true,
      ativo: true,
      ordem: 1,
      travada: false,
    },
    {
      id: '7f000000-0000-4000-8000-000000000004',
      posicao: 'traseira',
      rotulo: 'Traseira',
      instrucao: 'Traseira.',
      obrigatoria: true,
      ativo: true,
      ordem: 4,
      travada: false,
    },
    {
      id: '7f000000-0000-4000-8000-000000000005',
      posicao: 'painel_hodometro',
      rotulo: 'Painel (hodômetro)',
      instrucao: 'Painel.',
      obrigatoria: true,
      ativo: true,
      ordem: 5,
      travada: true,
    },
  ],
  perguntas: [
    {
      id: '7e000000-0000-4000-8000-000000000901',
      codigo: 'barulho_defeito',
      bloco: 'Perguntas da semana',
      rotulo: 'Algum barulho ou defeito?',
      tipo: 'sim_nao',
      ativo: true,
      abre_chamado: true,
      resposta_problema: 'sim',
      categoria_chamado: 'Motor',
      ordem: 1,
    },
    {
      id: '7e000000-0000-4000-8000-000000000903',
      codigo: 'pneus_bom_estado',
      bloco: 'Perguntas da semana',
      rotulo: 'Pneus em bom estado?',
      tipo: 'sim_nao',
      ativo: true,
      abre_chamado: false,
      resposta_problema: 'nao',
      categoria_chamado: null,
      ordem: 3,
    },
    {
      id: '7e000000-0000-4000-8000-000000000001',
      codigo: 'farol_esquerdo',
      bloco: 'Luzes e sinais',
      rotulo: 'Farol esquerdo',
      tipo: 'ok_nok',
      ativo: true,
      abre_chamado: false,
      resposta_problema: null,
      categoria_chamado: null,
      ordem: 1,
    },
    {
      id: '7e000000-0000-4000-8000-000000000002',
      codigo: 'gps',
      bloco: 'Documentos e cartões',
      rotulo: 'GPS',
      tipo: 'ok_nok',
      ativo: true,
      abre_chamado: false,
      resposta_problema: null,
      categoria_chamado: null,
      ordem: 6,
    },
  ],
};

export const VERSOES_API = [
  {
    id: MODELO_ID,
    versao: 3,
    ativo: true,
    atualizado_em: '2026-11-20T15:30:00.000Z',
    atualizado_por: 'sub-g',
    atualizado_por_nome: 'Gestora Teste',
    resumo: ['Foto desligada: Traseira'],
  },
];

export const regra = () => regraSchema.parse(REGRA_API);
export const regraFilial = () => regraSchema.parse(REGRA_FILIAL_API);
export const tanque = () => tanqueVeiculoSchema.parse(TANQUE_API);
export const modelo = () => modeloChecklistSchema.parse(MODELO_API);

/** fetch falso: responde por "MÉTODO /caminho" (sem a query) e guarda as chamadas. */
export function fetchFalso(respostas: Record<string, { status?: number; corpo: unknown }>) {
  const chamadas: { metodo: string; url: string; corpo?: unknown; auth?: string }[] = [];
  const http = (async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const metodo = init?.method ?? 'GET';
    const headers = (init?.headers ?? {}) as Record<string, string>;
    chamadas.push({
      metodo,
      url: `${u.pathname}${u.search}`,
      corpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      auth: headers.authorization,
    });
    const r = respostas[`${metodo} ${u.pathname}`];
    if (!r) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(r.corpo), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { http, chamadas };
}
