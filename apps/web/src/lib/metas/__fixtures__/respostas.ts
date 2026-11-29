// Respostas SINTÉTICAS da API (snake_case) para os testes de metas, Nota da Frota e diretoria.
export const F_ALFA = 'fa000000-0000-4000-8000-000000000001';
export const F_BETA = 'fb000000-0000-4000-8000-000000000002';
export const E_A = 'ea000000-0000-4000-8000-000000000001';
export const D_SERV = 'd5000000-0000-4000-8000-000000000001';
export const D_COM = 'dc000000-0000-4000-8000-000000000002';

const linha = (o: {
  filial: string;
  filialId: string;
  dep: string | null;
  depNome: string | null;
  mes: string;
  metaL: number | null;
  litros: number;
  gasto: number;
  porTipo?: Record<string, number>;
  metaManut: number | null;
  manut: number;
  metaKm: number | null;
  km: number;
  emDia: number;
  total: number;
}) => ({
  filial_id: o.filialId,
  filial: o.filial,
  empresa: 'Empresa A',
  cidade: o.filial,
  departamento_id: o.dep,
  departamento: o.depNome,
  mes: o.mes,
  combustivel: {
    meta_l: o.metaL,
    realizado_l: o.litros,
    gasto: o.gasto,
    pct: o.metaL ? Math.round((o.litros / o.metaL) * 100) : null,
    por_tipo: o.porTipo ?? { diesel: o.litros },
  },
  manutencao: {
    meta: o.metaManut,
    realizado: o.manut,
    pct: o.metaManut ? Math.round((o.manut / o.metaManut) * 100) : null,
  },
  custo_km: {
    meta: o.metaKm,
    realizado: o.km ? (o.gasto + o.manut) / o.km : null,
    pct: null,
    km: o.km,
    gasto: o.gasto + o.manut,
  },
  checklists: {
    meta_pct: 90,
    em_dia_pct: o.total ? Math.round((o.emDia / o.total) * 100) : null,
    em_dia: o.emDia,
    total: o.total,
  },
});

export const RESULTADO = {
  linhas: [
    linha({
      filial: 'Alfa',
      filialId: F_ALFA,
      dep: D_SERV,
      depNome: 'Serviços',
      mes: '2026-10',
      metaL: 900,
      litros: 810,
      gasto: 4500,
      metaManut: 4000,
      manut: 2000,
      metaKm: 1.1,
      km: 6000,
      emDia: 4,
      total: 4,
    }),
    linha({
      filial: 'Alfa',
      filialId: F_ALFA,
      dep: D_SERV,
      depNome: 'Serviços',
      mes: '2026-11',
      metaL: 900,
      litros: 990,
      gasto: 5500,
      metaManut: 4000,
      manut: 3000,
      metaKm: 1.1,
      km: 5000,
      emDia: 4,
      total: 4,
    }),
    linha({
      filial: 'Alfa',
      filialId: F_ALFA,
      dep: D_COM,
      depNome: 'Comercial',
      mes: '2026-11',
      metaL: 300,
      litros: 300,
      gasto: 1600,
      porTipo: { gasolina: 200, etanol: 100 },
      metaManut: 1500,
      manut: 0,
      metaKm: 1.2,
      km: 0,
      emDia: 4,
      total: 4,
    }),
    linha({
      filial: 'Beta',
      filialId: F_BETA,
      dep: D_SERV,
      depNome: 'Serviços',
      mes: '2026-11',
      metaL: 900,
      litros: 450,
      gasto: 2700,
      metaManut: 4000,
      manut: 1000,
      metaKm: 1.1,
      km: 3000,
      emDia: 1,
      total: 4,
    }),
  ],
  origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
  simulado: true,
};

export const METAS = [
  {
    id: 'm1',
    filial_id: null,
    filial: null,
    departamento_id: null,
    departamento: null,
    competencia_inicio: '2026-01-01',
    combustivel_litros_mes: 300,
    manutencao_reais_mes: 1500,
    custo_km_reais: 1.2,
    checklist_em_dia_pct: 90,
    padrao: true,
    atualizado_por: 'seed',
    atualizado_em: '2026-01-01T00:00:00.000Z',
    simulado: true,
  },
  {
    id: 'm2',
    filial_id: null,
    filial: null,
    departamento_id: D_SERV,
    departamento: 'Serviços',
    competencia_inicio: '2026-01-01',
    combustivel_litros_mes: 900,
    manutencao_reais_mes: 4000,
    custo_km_reais: 1.1,
    checklist_em_dia_pct: 90,
    padrao: false,
    atualizado_por: 'seed',
    atualizado_em: '2026-01-01T00:00:00.000Z',
  },
];

const componentes = (v: number) => [
  {
    codigo: 'checklists_em_dia',
    rotulo: 'Checklists em dia',
    valor: v,
    peso: 30,
    pontos: v * 30,
    detalhe: '8 de 10 veículo-semanas',
  },
  {
    codigo: 'chamados_no_prazo',
    rotulo: 'Chamados no prazo',
    valor: v,
    peso: 30,
    pontos: v * 30,
    detalhe: '3 de 4 chamados',
  },
  {
    codigo: 'cadastros_completos',
    rotulo: 'Cadastros completos',
    valor: v,
    peso: 20,
    pontos: v * 20,
    detalhe: '9 de 10 cadastros',
  },
  {
    codigo: 'chamados_com_responsavel',
    rotulo: 'Chamados com responsável',
    valor: null,
    peso: 20,
    pontos: 0,
    detalhe: '0 de 0 chamados',
  },
];

export const NOTA = {
  periodo: { de: '2026-11', ate: '2026-11' },
  pesos: {
    checklists_em_dia: 30,
    chamados_no_prazo: 30,
    cadastros_completos: 20,
    chamados_com_responsavel: 20,
  },
  geral: { nota: 70, faixa: 'atencao', componentes: componentes(0.7), motivo: 'Nota 70.' },
  itens: [
    {
      chave: F_ALFA,
      rotulo: 'Alfa',
      empresa: 'Empresa A',
      nota: 90,
      faixa: 'boa',
      componentes: componentes(0.9),
      motivo: 'Nota 90.',
    },
    {
      chave: F_BETA,
      rotulo: 'Beta',
      empresa: 'Empresa A',
      nota: 50,
      faixa: 'critica',
      componentes: componentes(0.5),
      motivo: 'Nota 50.',
    },
  ],
};

const filialRanking = (
  posicao: number,
  id: string,
  cidade: string,
  nota: number,
  excesso: number,
) => ({
  posicao,
  filial_id: id,
  filial: cidade,
  cidade,
  empresa_id: E_A,
  empresa: 'Empresa A',
  nota,
  faixa: nota >= 85 ? 'boa' : nota >= 65 ? 'atencao' : 'critica',
  gasto: 10000,
  excesso_meta_reais: excesso,
});

export const RESUMO = {
  gasto_total: 15800,
  gasto_periodo_anterior: 7000,
  variacao_pct: 125.7,
  excesso_meta_reais: -7628.62,
  nota_media: 70,
  filiais: 2,
  gasto_mensal: [{ mes: '2026-11', combustivel: 9800, manutencao: 4000, locacao: 2000 }],
  por_empresa: [
    {
      empresa_id: E_A,
      empresa: 'Empresa A',
      filiais: 2,
      gasto: 15800,
      excesso_meta_reais: -7628.62,
      nota_media: 70,
    },
  ],
  melhores: [filialRanking(1, F_ALFA, 'Alfa', 90, -1928.62)],
  piores: [filialRanking(2, F_BETA, 'Beta', 50, 8400)],
  onde_economizar: [
    {
      filial_id: F_BETA,
      filial: 'Beta',
      empresa: 'Empresa A',
      combustivel_pct: 112,
      manutencao_pct: 98,
      excesso_meta_reais: 8400,
    },
  ],
  origem: { combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' },
  simulado: false,
};

export const RANKING = {
  itens: [
    filialRanking(1, F_ALFA, 'Alfa', 90, -1928.62),
    filialRanking(2, F_BETA, 'Beta', 50, 8400),
  ],
  diferenca_melhor_pior: 40,
};

export const EMPRESAS = [
  { id: E_A, codigo: 'amazonia', nome: 'Empresa A', filiais: 2, veiculos: 3, simulado: true },
];
export const FILIAIS = [
  { id: F_ALFA, nome: 'Filial Alfa', cidade: 'Alfa', empresa_id: E_A },
  { id: F_BETA, nome: 'Filial Beta', cidade: 'Beta', empresa_id: E_A },
];
export const DEPARTAMENTOS = [
  { id: D_SERV, codigo: 'servicos', nome: 'Serviços' },
  { id: D_COM, codigo: 'comercial', nome: 'Comercial' },
];

/** fetch falso que responde pelas rotas acima; `falhar` = rota que devolve 500. */
export function fetchFalso(falhar?: string) {
  const chamadas: string[] = [];
  const http = (async (url: string | URL | Request) => {
    const u = new URL(String(url));
    chamadas.push(`${u.pathname}${u.search}`);
    const rotas: Record<string, unknown> = {
      '/empresas': EMPRESAS,
      '/filiais': FILIAIS,
      '/departamentos': DEPARTAMENTOS,
      '/metas': METAS,
      '/metas/resultado': RESULTADO,
      '/painel/nota-frota': NOTA,
      '/diretoria/resumo': RESUMO,
      '/diretoria/ranking': RANKING,
    };
    if (u.pathname === falhar) {
      return new Response(JSON.stringify({ message: 'Seu perfil não vê a visão da diretoria.' }), {
        status: 403,
      });
    }
    return new Response(JSON.stringify(rotas[u.pathname] ?? {}), { status: 200 });
  }) as typeof fetch;
  return { http, chamadas };
}
