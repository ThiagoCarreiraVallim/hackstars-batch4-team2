// Painel (F11), telão do pitch (D8) e Antes × Depois (D7). Mock: números do seed da demo,
// marcados como simulados. Troca futura: GET /painel?mes=2026-11 (ADR 0002).
import type { Origem, Tom } from '@frota/ui';
import { AGORA } from './__fixtures__/frota';
import { listarFiliais, listarVeiculos } from './veiculos';

export interface Kpi {
  rotulo: string;
  valor: string;
  variacao: string;
  tom: Tom;
}

export interface ItemNaMesa {
  id: string;
  rotulo: string;
  sub: string;
  quantidade: string;
  valor: number | null;
  valorTexto: string;
  passos: string[];
  fontes: { origem: Origem; texto?: string }[];
  href: string;
  cta: string;
}

export interface Excecao {
  id: string;
  rotulo: string;
  tom: Tom;
  funcionalidade: string;
  texto: string;
  origem: Origem;
  origemTexto?: string;
  href: string;
}

export interface FonteDados {
  nome: string;
  origem: Origem;
  cobertura: number;
  /** Veículos cobertos, em texto ("112 de 118"). */
  cobre: string;
  situacao: string;
  tom: Tom;
}

export interface AlertaDados {
  id: string;
  tipo: 'rastreador_mudo' | 'abastecimento_sem_km' | 'hodometro_volta' | 'arquivo_atrasado';
  /** Grupo do filtro da tela (Mudo, Km, Arquivo). */
  grupo: GrupoAlerta;
  rotulo: string;
  tom: Tom;
  texto: string;
  meta: string;
}

export type GrupoAlerta = 'mudo' | 'km' | 'arquivo';

export const GRUPOS_ALERTA: { id: GrupoAlerta; rotulo: string }[] = [
  { id: 'mudo', rotulo: 'Mudo' },
  { id: 'km', rotulo: 'Km' },
  { id: 'arquivo', rotulo: 'Arquivo' },
];

/** Filtros de alerta com a contagem de cada um ("Todos · 5", "Mudo · 2"…). */
export function filtrosAlerta(alertas: Pick<AlertaDados, 'grupo'>[]) {
  return [
    { id: '', rotulo: 'Todos', total: alertas.length },
    ...GRUPOS_ALERTA.map((g) => ({
      ...g,
      total: alertas.filter((a) => a.grupo === g.id).length,
    })),
  ];
}

export interface Painel {
  mes: string;
  atualizadoEm: Date;
  totalVeiculos: number;
  totalFiliais: number;
  kpis: Kpi[];
  naMesa: ItemNaMesa[];
  totalNaMesa: number;
  horasPoupadas: string;
  excecoes: Excecao[];
  semDigitacao: number;
  fontes: FonteDados[];
  alertas: AlertaDados[];
  simulado: true;
}

const NA_MESA: ItemNaMesa[] = [
  {
    id: 'os',
    rotulo: 'Km de serviço sem OS',
    sub: 'Cobrança de deslocamento que não foi feita · F06',
    quantidade: '1.284 km',
    valor: 3210,
    valorTexto: 'R$ 3.210,00',
    passos: [
      'Rastreadores somam 41.906 km em veículos de Serviços',
      'As OS do mês cobriram 40.622 km',
      'Sobram 1.284 km em 37 rotas sem OS ligada',
      '× R$ 2,50 por km da tabela de deslocamento (simulada)',
    ],
    fontes: [
      { origem: 'mobi7' },
      { origem: 'sigasul' },
      { origem: 'manual', texto: 'OS do sistema interno' },
    ],
    href: '/conciliacao',
    cta: 'Abrir conciliação de km',
  },
  {
    id: 'combustivel',
    rotulo: 'Abastecimentos suspeitos',
    sub: 'Litros acima do tanque ou sem km rodado · F06',
    quantidade: '6',
    valor: 1870.4,
    valorTexto: 'R$ 1.870,40',
    passos: [
      'Prime registrou 2.914 abastecimentos em novembro',
      '6 passaram da capacidade do tanque ou vieram sem km no rastreador',
      'Exemplo: RAA-8B13 abasteceu 78 L num tanque de 58 L (Strada, Sorriso)',
      'Soma dos litros excedentes × preço pago no posto',
    ],
    fontes: [{ origem: 'prime', texto: 'há 12 min' }, { origem: 'mobi7' }],
    href: '/conciliacao',
    cta: 'Ver os 6 abastecimentos',
  },
  {
    id: 'pneus',
    rotulo: 'Franquia de pneus não usada',
    sub: 'Pneus pagos no contrato que vencem antes da devolução · F09',
    quantidade: '9 pneus',
    valor: 7650,
    valorTexto: 'R$ 7.650,00',
    passos: [
      '14 veículos locados têm franquia de pneus no contrato',
      '9 pneus da franquia ainda não foram usados',
      'Os contratos terminam antes do próximo desgaste previsto',
      '× R$ 850,00 por pneu (preço de referência simulado)',
    ],
    fontes: [
      { origem: 'manual', texto: 'regras de contrato' },
      { origem: 'fatura', texto: 'Localiza e Transamérica' },
    ],
    href: '/veiculos/QBX4F21?aba=manutencao',
    cta: 'Ver regras do contrato na ficha',
  },
  {
    id: 'locadora',
    rotulo: 'Cobranças de locadora contestadas',
    sub: 'Com dossiê de fotos e período de posse · F07',
    quantidade: '3 de 5',
    valor: 4380,
    valorTexto: 'R$ 4.380,00',
    passos: [
      'A Localiza cobrou 5 reparos na devolução de 2 veículos',
      '3 danos já apareciam nas fotos de entrega ou em período anterior',
      'Contestação enviada com dossiê verificável por QR',
    ],
    fontes: [
      { origem: 'checklist', texto: 'com hash' },
      { origem: 'fatura', texto: 'Localiza 11/2026' },
    ],
    href: '/veiculos/QBX4F21?aba=danos',
    cta: 'Abrir ficha e dossiê',
  },
  {
    id: 'horas',
    rotulo: 'Horas poupadas no fechamento',
    sub: 'Hoje são 2-3 h por mês, segundo o desafio · F05',
    quantidade: '1 fechamento',
    valor: null,
    valorTexto: '2 h 28 min',
    passos: [
      'Outubro, feito à mão: 2 h 40 min (cronometrado, simulado)',
      'Novembro no Frota 360: 12 min até o envio',
      '41 NF-e lidas do XML, sem digitação',
      'Só 3 divergências pediram revisão humana',
    ],
    fontes: [{ origem: 'manual', texto: 'cronômetro do fechamento' }],
    href: '/fechamento',
    cta: 'Abrir fechamento de novembro',
  },
];

export async function obterPainel(): Promise<Painel> {
  const [veiculos, filiais] = await Promise.all([listarVeiculos(), listarFiliais()]);
  const manutencao = veiculos.filter((v) => v.situacao === 'manutencao').length;
  const bloqueados = veiculos.filter((v) => v.situacao === 'bloqueado').map((v) => v.placa);
  const totalNaMesa = NA_MESA.reduce((s, i) => s + (i.valor ?? 0), 0);
  return {
    mes: 'novembro/2026',
    atualizadoEm: AGORA,
    totalVeiculos: veiculos.length,
    totalFiliais: filiais.length,
    kpis: [
      {
        rotulo: 'Veículos ativos',
        valor: String(veiculos.length),
        variacao: `${manutencao} em manutenção`,
        tom: 'neutro',
      },
      {
        rotulo: 'Checklists em dia',
        valor: '84%',
        variacao: '109 de 130 · ↑ 31 pp vs. papel',
        tom: 'sucesso',
      },
      {
        rotulo: 'Bloqueados no Prime',
        valor: String(bloqueados.length),
        variacao: '1 com liberação de emergência',
        tom: 'critico',
      },
      {
        rotulo: 'Custo por km',
        valor: 'R$ 1,84',
        variacao: '↓ R$ 0,03 vs. outubro',
        tom: 'neutro',
      },
      {
        rotulo: 'Dados sem digitação',
        valor: '91%',
        variacao: '↑ 6 pp vs. outubro',
        tom: 'sucesso',
      },
    ],
    naMesa: NA_MESA,
    totalNaMesa,
    horasPoupadas: '2 h 28 min',
    excecoes: [
      {
        id: 'bloq',
        rotulo: 'Bloqueado',
        tom: 'critico',
        funcionalidade: 'F04',
        texto: `${bloqueados.length} veículos bloqueados no Prime: ${bloqueados.map(placaComHifen).join(', ')}`,
        origem: 'prime',
        origemTexto: 'há 12 min',
        href: '/veiculos?situacao=bloqueado',
      },
      {
        id: 'emerg',
        rotulo: 'Emergência',
        tom: 'atencao',
        funcionalidade: 'F04 · I11',
        texto: 'QBX-4F21 liberado para 40 L até 18:00 com checklist pendente',
        origem: 'prime',
        origemTexto: 'aprovado por Carla Mendes (Sinop) às 07:55',
        href: '/veiculos/QBX4F21',
      },
      {
        id: 'dano',
        rotulo: 'Sugestão IA',
        tom: 'ia',
        funcionalidade: 'F07',
        texto: 'Possível dano na porta traseira esquerda de QBX-4F21',
        origem: 'ia',
        origemTexto: 'checklist 28/11 · confirmar ou descartar',
        href: '/veiculos/QBX4F21?aba=danos',
      },
      {
        id: 'multa',
        rotulo: 'Prazo',
        tom: 'atencao',
        funcionalidade: 'F10 · I12',
        texto: 'Indicar condutor da multa AIT 4471-22 até 30/11',
        origem: 'ia',
        origemTexto: 'período de posse sugere Marcos Lima',
        href: '/veiculos/QBX4F21',
      },
    ],
    semDigitacao: 0.91,
    fontes: [
      {
        nome: 'Prime API',
        origem: 'prime',
        cobertura: 1,
        cobre: '130 de 130',
        situacao: 'em dia',
        tom: 'sucesso',
      },
      {
        nome: 'CSV Mobi7 · hoje 06:00',
        origem: 'mobi7',
        cobertura: 112 / 118,
        cobre: '112 de 118',
        situacao: '6 mudos',
        tom: 'atencao',
      },
      {
        nome: 'CSV SigaSul · 25/11',
        origem: 'sigasul',
        cobertura: 9 / 12,
        cobre: '9 de 12',
        situacao: '3 dias sem',
        tom: 'critico',
      },
      {
        nome: 'Checklists · hoje',
        origem: 'checklist',
        cobertura: 109 / 130,
        cobre: '109 de 130',
        situacao: '21 pendentes',
        tom: 'atencao',
      },
    ],
    alertas: [
      {
        id: 'a1',
        tipo: 'rastreador_mudo',
        grupo: 'mudo',
        rotulo: 'Rastreador mudo',
        tom: 'critico',
        texto: 'RAC-2J09 sem posição há 4 dias, mas abasteceu 2 vezes no Prime',
        meta: 'Lucas do Rio Verde · SigaSul · último sinal 24/11 15:12',
      },
      {
        id: 'a2',
        tipo: 'rastreador_mudo',
        grupo: 'mudo',
        rotulo: 'Rastreador mudo',
        tom: 'atencao',
        texto: 'QHT-3C58 sem posição desde 26/11; último ponto na MT-220',
        meta: 'Sinop · Mobi7 · pode ser área sem sinal',
      },
      {
        id: 'a3',
        tipo: 'abastecimento_sem_km',
        grupo: 'km',
        rotulo: 'Sem km rastreado',
        tom: 'atencao',
        texto: 'RAA-8B13 abasteceu 78 L (tanque de 58 L) sem km rodado no rastreador',
        meta: 'Sorriso · Prime × Mobi7 · 27/11',
      },
      {
        id: 'a4',
        tipo: 'hodometro_volta',
        grupo: 'km',
        rotulo: 'Hodômetro voltou',
        tom: 'atencao',
        texto: 'QCT-7H44 informou 97.540 km depois de 97.910 km',
        meta: 'Cuiabá · checklist 27/11 × Prime',
      },
      {
        id: 'a5',
        tipo: 'arquivo_atrasado',
        grupo: 'arquivo',
        rotulo: 'Arquivo atrasado',
        tom: 'critico',
        texto: 'SigaSul sem CSV há 3 dias: 12 veículos sem rota',
        meta: 'última importação 25/11 06:00',
      },
    ],
    simulado: true,
  };
}

const placaComHifen = (p: string) => `${p.slice(0, 3)}-${p.slice(3)}`;

export interface EtapaTelao {
  id: string;
  rotulo: string;
  /** Subtexto quando a etapa já aconteceu (hora e detalhe). */
  feito: string;
}

export interface IndicadoresTelao {
  prime: 'BLOQUEADO' | 'LIBERADO';
  checklistsEmDia: string;
  checklistsSub: string;
  bloqueados: number;
  bloqueadosSub: string;
}

export interface Telao {
  placa: string;
  modelo: string;
  checklistUrl: string;
  instrucoes: string[];
  etapas: EtapaTelao[];
  antes: IndicadoresTelao;
  depois: IndicadoresTelao;
  /** Cronômetro do QR até a liberação (min:s). */
  tempoJurado: string;
  /** Trilha de auditoria ao vivo: a 1ª linha é o estado inicial; depois uma por etapa. */
  log: { hora: string; texto: string }[];
  notas: { inicio: string; andamento: string; liberado: string };
  simulado: true;
}

/** GET /telao/demo — roteiro do telão (V2-D8). Os horários são do ensaio (simulados). */
export async function obterTelao(): Promise<Telao> {
  return {
    placa: 'QBX-4F21',
    modelo: 'Toyota Hilux 4x4 · Localiza · Sinop',
    checklistUrl: '/campo/checklist?veiculo=QBX4F21',
    instrucoes: ['1 · Escaneie', '2 · Tire 5 fotos', '3 · Assine'],
    etapas: [
      { id: 'qr', rotulo: 'QR lido', feito: '14:32:05 · celular do jurado' },
      { id: 'fotos', rotulo: 'Fotos 5 de 5', feito: '14:33:10 · 1 refeita: tremida' },
      { id: 'assinatura', rotulo: 'Assinado', feito: '14:33:41 · km lido da foto' },
      { id: 'liberacao', rotulo: 'Prime liberou', feito: '14:33:43 · em 2 s' },
    ],
    antes: {
      prime: 'BLOQUEADO',
      checklistsEmDia: '84%',
      checklistsSub: '109 de 130 veículos',
      bloqueados: 3,
      bloqueadosSub: 'QBX-4F21, RAC-2J09, QCT-7H44',
    },
    depois: {
      prime: 'LIBERADO',
      checklistsEmDia: '85%',
      checklistsSub: '↑ 1 pp agora · 110 de 130',
      bloqueados: 2,
      bloqueadosSub: '↓ 1 agora · QBX-4F21 liberado',
    },
    tempoJurado: '1:38',
    log: [
      {
        hora: '14:30:00',
        texto: 'Telão pronto · QBX-4F21 bloqueado no Prime (checklist vencido em 27/11)',
      },
      {
        hora: '14:32:05',
        texto: 'QR do adesivo lido · checklist aberto já com o veículo identificado',
      },
      { hora: '14:33:10', texto: '5 fotos aceitas no celular · 1 refeita por estar tremida' },
      { hora: '14:33:41', texto: 'Checklist assinado · km 84.318 lido da foto do painel' },
      { hora: '14:33:43', texto: 'Prime confirmou a liberação do cartão · indicador atualizado' },
    ],
    notas: {
      inicio: 'Checklist semanal vencido desde 27/11',
      andamento: 'Checklist em andamento no celular do jurado',
      liberado: 'Liberado às 14:33:43, 2 s depois da assinatura',
    },
    simulado: true,
  };
}

export type IdProcesso = 'fechamento' | 'checklist' | 'atendimento';

export interface PassoProcesso {
  texto: string;
  tempo: string;
}

export interface ProcessoAntesDepois {
  id: IdProcesso;
  rotulo: string;
  hoje: { passos: PassoProcesso[]; total: string };
  depois: { passos: PassoProcesso[]; total: string };
  ganho: string;
  ganhoNota: string;
}

export interface IndicadorMelhoria {
  indicador: string;
  hoje: string;
  comSolucao: string;
  medidoEm: string;
}

export interface AntesDepois {
  processos: { id: IdProcesso; rotulo: string }[];
  processo: ProcessoAntesDepois;
  indicadores: IndicadorMelhoria[];
  simulado: true;
}

const p = (texto: string, tempo: string): PassoProcesso => ({ texto, tempo });

const PROCESSOS: ProcessoAntesDepois[] = [
  {
    id: 'fechamento',
    rotulo: 'Fechamento mensal',
    hoje: {
      passos: [
        p('Entrar no portal da Localiza e baixar as faturas', '20 min'),
        p('Baixar faturas da Transamérica e as NF por e-mail', '20 min'),
        p('Exportar o relatório do Prime por filial', '20 min'),
        p('Organizar os arquivos de cada uma das 20 filiais', '25 min'),
        p('Conferir valores na planilha', '35 min'),
        p('Juntar os PDFs numa ferramenta online', '15 min'),
        p('Inserir a assinatura', '5 min'),
        p('Enviar ao financeiro', '5 min'),
      ],
      total: '8 etapas · ~2 h 25 min',
    },
    depois: {
      passos: [
        p('Coleta e leitura dos documentos (XML sem IA; PDF com IA)', '0 min'),
        p('Revisar só as divergências apontadas', '8 min'),
        p('Assinar e enviar os pacotes por filial', '2 min'),
      ],
      total: '3 etapas · ~10 min',
    },
    ganho: '-93% de tempo',
    ganhoNota: 'e sem retrabalho quando o atendimento interrompe o fechamento',
  },
  {
    id: 'checklist',
    rotulo: 'Checklist',
    hoje: {
      passos: [
        p('Imprimir a folha A4 do checklist', '5 min'),
        p('Preencher à mão na entrega do veículo', '10 min'),
        p('Fotografar o veículo com o celular pessoal', '5 min'),
        p('Mandar as fotos pelo WhatsApp', '5 min'),
        p('Gestor salvar as fotos numa pasta', '10 min'),
        p('Pedir as fotos de novo quando o formato muda', '-'),
      ],
      total: '6 etapas · ~35 min por veículo',
    },
    depois: {
      passos: [
        p('Condutor abre o app e segue as fotos guiadas (funciona sem sinal)', '2 min'),
        p('Hash, data, GPS e responsável gravados sozinhos', '0 min'),
        p('Atrasou? O Prime bloqueia o abastecimento até concluir', '0 min'),
      ],
      total: '1 etapa humana · ~2 min',
    },
    ganho: 'cobertura acima de 90%',
    ganhoNota: 'bloqueio no Prime garante adesão; fotos comparáveis semana a semana',
  },
  {
    id: 'atendimento',
    rotulo: 'Atendimento',
    hoje: {
      passos: [
        p('Condutor manda mensagem no WhatsApp', '-'),
        p('Gestor lê entre outras conversas', 'horas'),
        p('Resolve de cabeça, por telefone', '-'),
        p('Nada fica registrado', '-'),
      ],
      total: 'invisível · sem dados',
    },
    depois: {
      passos: [
        p('Mensagem vira chamado com categoria sugerida', 'na hora'),
        p('Gestão confirma, define prazo e responde pelo WhatsApp', '~5 min'),
        p('Fila mostra volume, prazo e causas recorrentes', 'contínuo'),
      ],
      total: 'rastreável · com SLA',
    },
    ganho: '100% dos atendimentos registrados',
    ganhoNota: 'tempo de resposta e causas recorrentes passam a ser medidos',
  },
];

const INDICADORES: IndicadorMelhoria[] = [
  {
    indicador: 'Tempo do pacote mensal',
    hoje: '2-3 h (até 2 dias)',
    comSolucao: '~10 min',
    medidoEm: 'Fechamento · cronômetro',
  },
  {
    indicador: '% veículos com checklist em dia',
    hoje: 'desconhecido',
    comSolucao: 'meta acima de 90%',
    medidoEm: 'Painel · KPI e ranking',
  },
  {
    indicador: 'Tempo entre ocorrência e registro',
    hoje: 'dias (WhatsApp)',
    comSolucao: 'minutos',
    medidoEm: 'Chamados · primeira resposta',
  },
  {
    indicador: '% dados consolidados automaticamente',
    hoje: '~0%',
    comSolucao: 'exibido por veículo',
    medidoEm: 'Ficha 360 · origem dos dados',
  },
  {
    indicador: 'Manutenções com histórico completo',
    hoje: 'parcial',
    comSolucao: '100% das importadas',
    medidoEm: 'Ficha 360 · aba de manutenção',
  },
];

/** GET /antes-depois?processo= — passos "Hoje" × "Frota 360" e indicadores (C5, D7). */
export async function obterAntesDepois(processo?: string): Promise<AntesDepois> {
  return {
    processos: PROCESSOS.map(({ id, rotulo }) => ({ id, rotulo })),
    processo: PROCESSOS.find((x) => x.id === processo) ?? PROCESSOS[0]!,
    indicadores: INDICADORES,
    simulado: true,
  };
}
// --- Orçado × realizado (planilha "Custo Operacional" do cliente, 28/11) ------------------
// Previsto: importado da planilha de orçamento por área. Realizado: combustível do Prime
// (cartão) e locação das faturas das locadoras (fechamento F05). Valores SIMULADOS.
// Troca futura: GET /orcamento?periodo=mes|ano.

export const AREAS_ORCAMENTO = [
  'ADM',
  'Corporativo',
  'Negócios Digitais',
  'Máquinas',
  'Peças',
  'Serviços',
] as const;
export type AreaOrcamento = (typeof AREAS_ORCAMENTO)[number];

export interface ValorOrcado {
  previsto: number;
  realizado: number;
  desvio: number;
  /** realizado ÷ previsto (1 = 100 % da meta). */
  pctMeta: number;
  tom: Tom;
}

export interface LinhaOrcado {
  area: AreaOrcamento;
  combustivel: ValorOrcado;
  locacao: ValorOrcado;
}

export interface OrcadoRealizado {
  periodo: 'mes' | 'ano';
  rotuloPeriodo: string;
  linhas: LinhaOrcado[];
  total: { combustivel: ValorOrcado; locacao: ValorOrcado; geral: ValorOrcado };
  dentroDaMeta: boolean;
  simulado: true;
}

/** Desvio e % da meta. Até 100 % = dentro; até 105 % = atenção; acima = estourado. */
export function compararOrcado(previsto: number, realizado: number): ValorOrcado {
  const pctMeta = previsto > 0 ? realizado / previsto : realizado > 0 ? Infinity : 1;
  return {
    previsto,
    realizado,
    desvio: Math.round((realizado - previsto) * 100) / 100,
    pctMeta,
    tom: pctMeta <= 1 ? 'sucesso' : pctMeta <= 1.05 ? 'atencao' : 'critico',
  };
}

// [combustível previsto, realizado, locação previsto, realizado] de novembro, por área.
const ORCADO_MES: Record<AreaOrcamento, [number, number, number, number]> = {
  ADM: [2_400, 2_180, 4_800, 4_800],
  Corporativo: [3_100, 3_420, 6_500, 6_500],
  'Negócios Digitais': [900, 760, 1_500, 1_500],
  Máquinas: [8_600, 9_140, 12_400, 12_950],
  Peças: [6_200, 5_890, 9_300, 9_300],
  Serviços: [31_500, 33_870, 58_900, 61_240],
};
// Fator do realizado acumulado jan–nov em relação a 11 × previsto do mês (simulado).
const FATOR_ANO: Record<AreaOrcamento, [number, number]> = {
  ADM: [0.95, 1],
  Corporativo: [1.04, 1],
  'Negócios Digitais': [0.86, 0.98],
  Máquinas: [1.02, 1.01],
  Peças: [0.97, 1],
  Serviços: [1.03, 1.02],
};

export async function obterOrcadoRealizado(
  periodo: 'mes' | 'ano' = 'mes',
): Promise<OrcadoRealizado> {
  const linhas = AREAS_ORCAMENTO.map((area) => {
    const [cp, cr, lp, lr] = ORCADO_MES[area];
    const [fc, fl] = FATOR_ANO[area];
    return periodo === 'mes'
      ? { area, combustivel: compararOrcado(cp, cr), locacao: compararOrcado(lp, lr) }
      : {
          area,
          combustivel: compararOrcado(cp * 11, Math.round(cp * 11 * fc)),
          locacao: compararOrcado(lp * 11, Math.round(lp * 11 * fl)),
        };
  });
  const soma = (k: 'combustivel' | 'locacao', c: 'previsto' | 'realizado') =>
    linhas.reduce((s, l) => s + l[k][c], 0);
  const combustivel = compararOrcado(
    soma('combustivel', 'previsto'),
    soma('combustivel', 'realizado'),
  );
  const locacao = compararOrcado(soma('locacao', 'previsto'), soma('locacao', 'realizado'));
  const geral = compararOrcado(
    combustivel.previsto + locacao.previsto,
    combustivel.realizado + locacao.realizado,
  );
  return {
    periodo,
    rotuloPeriodo: periodo === 'mes' ? 'novembro/2026' : 'jan–nov/2026',
    linhas,
    total: { combustivel, locacao, geral },
    dentroDaMeta: geral.pctMeta <= 1,
    simulado: true,
  };
}
