// Integrações e importação (F02, tela D3). Mock com dados SIMULADOS: fontes de dados, mapa de
// colunas salvo por fornecedor e prévia validada antes de gravar (R7). A relação de veículos
// e o orçamento passam por validação zod de verdade, linha a linha.
// Troca futura: GET /integracoes/fontes e POST /importacoes/previa?fonte=&layout= (o arquivo
// vai no corpo); a API devolve o mesmo formato de PreviaImportacao.
import { mascararCnh, placaSchema } from '@frota/domain';
import type { Tom } from '@frota/ui';
import { z } from 'zod';
import { AGORA } from './__fixtures__/frota';
import { AREAS_ORCAMENTO, obterOrcadoRealizado } from './painel';
import { listarFiliais } from './veiculos';

export const FONTES_IMPORTACAO = [
  'prime',
  'rastreador',
  'locadora',
  'multas',
  'veiculos',
  'orcamento',
] as const;
export type IdFonte = (typeof FONTES_IMPORTACAO)[number];

export interface FonteImportacao {
  id: IdFonte;
  nome: string;
  selo: string;
  tom: Tom;
  descricao: string;
  ultima: string;
}

export interface Mapeamento {
  coluna: string;
  campo: string;
  regra: string;
}

export interface ErroImportacao {
  linha: number;
  /** Placa ou chave da linha, como veio no arquivo. */
  chave: string;
  mensagem: string;
}

export interface ContadoresImportacao {
  validas: number;
  comErro: number;
  duplicadas: number;
}

export interface PreviaImportacao {
  fonte: IdFonte;
  titulo: string;
  arquivo: string;
  totalLinhas: number;
  enviadoPor: string;
  enviadoEm: string;
  /** Mapas salvos por fornecedor (só o rastreador tem mais de um). */
  layouts: { id: string; rotulo: string }[];
  layout: string | null;
  etapas: { rotulo: string; feita: boolean }[];
  mapeamento: Mapeamento[];
  contadores: ContadoresImportacao;
  /** Só as linhas recusadas. */
  erros: ErroImportacao[];
  observacao: string | null;
  simulado: true;
}

/** Lê `?fonte=` e cai no rastreador (o caso do artboard). */
export function lerFonte(valor: string | undefined): IdFonte {
  return FONTES_IMPORTACAO.find((f) => f.toString() === valor) ?? 'rastreador';
}

export async function listarFontesImportacao(): Promise<FonteImportacao[]> {
  return [
    {
      id: 'prime',
      nome: 'Prime',
      selo: 'API',
      tom: 'sucesso',
      descricao: 'Abastecimento · consumo, postos, bloqueio',
      ultima: 'Sincronizado há 12 min · 1.240 registros/mês',
    },
    {
      id: 'rastreador',
      nome: 'Rastreador',
      selo: 'CSV',
      tom: 'neutro',
      descricao: 'Mobi7 (Localiza) e SigaSul (própria) · rotas e km',
      ultima: 'Mobi7 hoje 06:00 · SigaSul 27/11 06:00',
    },
    {
      id: 'locadora',
      nome: 'Locadora',
      selo: 'PDF + IA',
      tom: 'ia',
      descricao: 'Faturas Localiza e Transamérica',
      ultima: '15 faturas de novembro lidas',
    },
    {
      id: 'multas',
      nome: 'Multas',
      selo: 'CSV',
      tom: 'neutro',
      descricao: 'Notificações de infração · prazo de indicação',
      ultima: 'Última importação 26/11',
    },
    {
      id: 'veiculos',
      nome: 'Relação de veículos',
      selo: 'XLSX',
      tom: 'neutro',
      descricao: 'Planilha .xlsx · placa, filial, condutor e CNH',
      ultima: 'Última importação 28/11 09:30',
    },
    {
      id: 'orcamento',
      nome: 'Orçamento',
      selo: 'XLSX',
      tom: 'neutro',
      descricao: 'Planilha "Custo Operacional" · previsto por área',
      ultima: 'Orçamento 2026 importado em 05/01',
    },
  ];
}

const ETAPAS_ARQUIVO = (mapa: string) => [
  { rotulo: '1 · Arquivo recebido', feita: true },
  { rotulo: `2 · Colunas mapeadas (${mapa})`, feita: true },
  { rotulo: '3 · Revisar e importar', feita: false },
];

const LAYOUTS_RASTREADOR = [
  { id: 'mobi7', rotulo: 'Mobi7' },
  { id: 'sigasul', rotulo: 'SigaSul' },
];

const MAPA_MOBI7: Mapeamento[] = [
  { coluna: 'PLACA', campo: 'veiculo.placa', regra: 'formato Mercosul ou antigo' },
  { coluna: 'DT_INICIO', campo: 'rota.inicio', regra: 'dd/mm/aaaa hh:mm → ISO' },
  { coluna: 'DT_FIM', campo: 'rota.fim', regra: 'após o início' },
  { coluna: 'KM_PERCORRIDO', campo: 'rota.km', regra: 'número ≥ 0, vírgula decimal' },
  { coluna: 'MOTORISTA', campo: 'rota.condutor', regra: 'casa com cadastro (sugestão)' },
  { coluna: 'ODOMETRO_FINAL', campo: 'veiculo.hodometro', regra: 'não pode diminuir' },
];

const MAPA_SIGASUL: Mapeamento[] = [
  { coluna: 'Veiculo', campo: 'veiculo.placa', regra: 'formato Mercosul ou antigo' },
  { coluna: 'Data Saida', campo: 'rota.inicio', regra: 'aaaa-mm-dd hh:mm:ss → ISO' },
  { coluna: 'Data Chegada', campo: 'rota.fim', regra: 'após o início' },
  { coluna: 'Distancia (m)', campo: 'rota.km', regra: 'metros ÷ 1000' },
  { coluna: 'Condutor/ID', campo: 'rota.condutor', regra: 'ID do iButton → condutor' },
  { coluna: 'Hodometro', campo: 'veiculo.hodometro', regra: 'não pode diminuir' },
];

function previaRastreador(layout: string): PreviaImportacao {
  const sigasul = layout === 'sigasul';
  return {
    fonte: 'rastreador',
    titulo: 'Importar rotas de rastreamento',
    arquivo: sigasul ? 'sigasul_viagens_novembro.xlsx' : 'mobi7_rotas_2026-11-27.csv',
    totalLinhas: sigasul ? 412 : 316,
    enviadoPor: 'Ana Ribeiro',
    enviadoEm: sigasul ? '27/11 06:00' : 'hoje 06:00',
    layouts: LAYOUTS_RASTREADOR,
    layout: sigasul ? 'sigasul' : 'mobi7',
    etapas: ETAPAS_ARQUIVO('mapa salvo'),
    mapeamento: sigasul ? MAPA_SIGASUL : MAPA_MOBI7,
    contadores: sigasul
      ? { validas: 409, comErro: 2, duplicadas: 1 }
      : { validas: 312, comErro: 4, duplicadas: 0 },
    erros: sigasul
      ? [
          { linha: 57, chave: 'RAC2J09', mensagem: 'Distância negativa (-1.200 m)' },
          { linha: 311, chave: 'ID 0091', mensagem: 'iButton sem condutor cadastrado' },
        ]
      : [
          {
            linha: 48,
            chave: 'QBX4F21',
            mensagem: 'Hodômetro menor que o último registro (84.290 → 83.100)',
          },
          { linha: 131, chave: 'RTA-0000', mensagem: 'Placa não encontrada no cadastro da frota' },
          { linha: 207, chave: 'QCT-7H44', mensagem: 'Data de fim anterior à data de início' },
          { linha: 290, chave: 'RAA-8B13', mensagem: 'km vazio' },
        ],
    observacao: null,
    simulado: true,
  };
}

function previaPrime(): PreviaImportacao {
  return {
    fonte: 'prime',
    titulo: 'Sincronização do Prime',
    arquivo: 'API · abastecimentos de 28/11',
    totalLinhas: 1243,
    enviadoPor: 'sincronização automática',
    enviadoEm: 'há 12 min',
    layouts: [],
    layout: null,
    etapas: [
      { rotulo: '1 · API consultada', feita: true },
      { rotulo: '2 · Campos do contrato da API', feita: true },
      { rotulo: '3 · Gravado sozinho', feita: true },
    ],
    mapeamento: [
      { coluna: 'placa', campo: 'veiculo.placa', regra: 'formato Mercosul ou antigo' },
      { coluna: 'data_hora', campo: 'abastecimento.data', regra: 'ISO com fuso' },
      { coluna: 'litros', campo: 'abastecimento.litros', regra: 'até a capacidade do tanque' },
      { coluna: 'valor_total', campo: 'abastecimento.valor', regra: 'R$ ≥ 0' },
      { coluna: 'hodometro', campo: 'abastecimento.km', regra: 'não pode diminuir' },
      { coluna: 'posto.cnpj', campo: 'abastecimento.posto', regra: 'CNPJ válido' },
    ],
    contadores: { validas: 1240, comErro: 0, duplicadas: 3 },
    erros: [],
    observacao: 'Duplicadas: o Prime reenviou 3 abastecimentos já gravados; foram ignorados.',
    simulado: true,
  };
}

function previaLocadora(): PreviaImportacao {
  return {
    fonte: 'locadora',
    titulo: 'Ler faturas de locadora',
    arquivo: 'localiza-11-2026.pdf + transamerica-11-2026.pdf',
    totalLinhas: 58,
    enviadoPor: 'Ana Ribeiro',
    enviadoEm: '25/11 10:12',
    layouts: [],
    layout: null,
    etapas: [
      { rotulo: '1 · PDF recebido', feita: true },
      { rotulo: '2 · Lido por IA', feita: true },
      { rotulo: '3 · Revisar e importar', feita: false },
    ],
    mapeamento: [
      { coluna: 'Placa', campo: 'veiculo.placa', regra: 'tem que estar no contrato' },
      { coluna: 'Período', campo: 'fatura.competencia', regra: 'mês da fatura' },
      { coluna: 'Valor da locação', campo: 'fatura.valor', regra: 'confere com o contrato' },
      { coluna: 'Km excedente', campo: 'fatura.kmExcedente', regra: 'confere com o rastreador' },
      { coluna: 'Avarias', campo: 'fatura.avarias', regra: 'confere com o dossiê de fotos' },
    ],
    contadores: { validas: 56, comErro: 2, duplicadas: 0 },
    erros: [
      {
        linha: 14,
        chave: 'RAA8B13',
        mensagem: 'Valor lido pela IA com baixa confiança · revisar no PDF',
      },
      { linha: 41, chave: 'QZX1A90', mensagem: 'Veículo não está no contrato da Transamérica' },
    ],
    observacao: 'Leitura por IA: cada linha vale só depois da revisão de uma pessoa (R10).',
    simulado: true,
  };
}

function previaMultas(): PreviaImportacao {
  return {
    fonte: 'multas',
    titulo: 'Importar notificações de multa',
    arquivo: 'multas_novembro_2026.csv',
    totalLinhas: 11,
    enviadoPor: 'Ana Ribeiro',
    enviadoEm: '26/11 15:40',
    layouts: [],
    layout: null,
    etapas: ETAPAS_ARQUIVO('mapa salvo'),
    mapeamento: [
      { coluna: 'AIT', campo: 'multa.auto', regra: 'único por órgão' },
      { coluna: 'PLACA', campo: 'veiculo.placa', regra: 'tem que estar na frota' },
      { coluna: 'DATA_INFRACAO', campo: 'multa.data', regra: 'dd/mm/aaaa hh:mm → ISO' },
      { coluna: 'VALOR', campo: 'multa.valor', regra: 'R$ ≥ 0' },
      { coluna: 'ENQUADRAMENTO', campo: 'multa.enquadramento', regra: 'código do CTB' },
      { coluna: 'PRAZO_INDICACAO', campo: 'multa.prazo', regra: 'depois da data da infração' },
    ],
    contadores: { validas: 9, comErro: 1, duplicadas: 1 },
    erros: [{ linha: 6, chave: 'ABC1D23', mensagem: 'Placa não encontrada no cadastro da frota' }],
    observacao:
      'O condutor de cada multa é sugerido pelo período de posse e confirmado pela gestão.',
    simulado: true,
  };
}

// --- Relação de veículos (planilha .xlsx do cliente) -------------------------------------

export const COLUNAS_RELACAO_VEICULOS = [
  'PLACA',
  'FILIAL',
  'CONDUTOR',
  'CNH',
  'VALIDADE',
  'TIPO FROTA',
  'USO',
] as const;
export type LinhaRelacaoVeiculos = Record<(typeof COLUNAS_RELACAO_VEICULOS)[number], string>;

export const TIPOS_FROTA_PLANILHA = [
  'PRÓPRIO',
  'LOCALIZA',
  'TRANSAMÉRICA',
  'LOCAÇÃO DAS AMÉRICAS',
] as const;
export const USOS_PLANILHA = ['INDIVIDUAL', 'USO COLETIVO'] as const;
const SEM_CONDUTOR = 'SEM CONDUTOR FIXO';

const MAPA_RELACAO: Mapeamento[] = [
  { coluna: 'PLACA', campo: 'veiculo.placa', regra: 'Mercosul ou antigo · repetida é ignorada' },
  { coluna: 'FILIAL', campo: 'veiculo.filial', regra: 'tem que existir no cadastro' },
  { coluna: 'CONDUTOR', campo: 'condutor.nome', regra: `"${SEM_CONDUTOR}" só com uso coletivo` },
  { coluna: 'CNH', campo: 'condutor.cnh', regra: '11 dígitos · exibida mascarada (LGPD)' },
  { coluna: 'VALIDADE', campo: 'condutor.cnhValidade', regra: 'dd/mm/aaaa · vencida vira erro' },
  { coluna: 'TIPO FROTA', campo: 'contrato.tipo', regra: TIPOS_FROTA_PLANILHA.join(', ') },
  { coluna: 'USO', campo: 'veiculo.uso', regra: USOS_PLANILHA.join(' ou ') },
];

// Planilha SIMULADA (nomes, CNHs e placas fictícios).
const PLANILHA_VEICULOS: string[][] = [
  ['QBX4F21', 'Sinop', 'João Pereira', '73019264821', '14/03/2029', 'LOCALIZA', 'INDIVIDUAL'],
  ['RAA8B13', 'Sorriso', 'Marcos Lima', '51820447310', '08/08/2029', 'LOCALIZA', 'INDIVIDUAL'],
  ['QCT7H44', 'Cuiabá', SEM_CONDUTOR, '', '', 'PRÓPRIO', 'USO COLETIVO'],
  [
    'RBF5C30',
    'Lucas do Rio Verde',
    'Paula Souza',
    '60931172208',
    '10/12/2026',
    'TRANSAMÉRICA',
    'INDIVIDUAL',
  ],
  [
    'QDE1K77',
    'Nova Mutum',
    'Carla Nunes',
    '28471039562',
    '22/05/2028',
    'LOCAÇÃO DAS AMÉRICAS',
    'INDIVIDUAL',
  ],
  ['QBX4F2', 'Sinop', 'Diego Alves', '39182746501', '01/02/2030', 'LOCALIZA', 'INDIVIDUAL'],
  [
    'RCK3E58',
    'Guarantã do Norte',
    'Lucas Mota',
    '84720193645',
    '17/09/2027',
    'PRÓPRIO',
    'INDIVIDUAL',
  ],
  ['QAH9D02', 'Tapurah', 'Paulo Henrique', '44107265517', '02/11/2026', 'LOCALIZA', 'INDIVIDUAL'],
  ['RAA8B13', 'Sorriso', 'Marcos Lima', '51820447310', '08/08/2029', 'LOCALIZA', 'INDIVIDUAL'],
  ['RAC2J09', 'Lucas do Rio Verde', '', '', '', 'TRANSAMÉRICA', 'INDIVIDUAL'],
  ['PZK3C55', 'Nova Mutum', 'Rafael Dias', '9182', '30/06/2028', 'PRÓPRIO', 'INDIVIDUAL'],
  ['NJH6D02', 'Rondonópolis', SEM_CONDUTOR, '', '', 'LOCAÇÃO DAS AMÉRICAS', 'USO COLETIVO'],
  [
    'QFN2D30',
    'Sorriso',
    'Bruna Teles',
    '57302918466',
    '19/04/2031',
    'LOCAÇÃO DAS AMÉRICAS',
    'INDIVIDUAL',
  ],
  [
    'QLM8E14',
    'Alta Floresta',
    'Igor Prado',
    '61039284757',
    '03/10/2027',
    'FROTA RURAL',
    'INDIVIDUAL',
  ],
];

const semAcento = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

/** "dd/mm/aaaa" → Date no fim do dia em MT, ou null se inválida. */
export function lerDataBr(valor: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const utc = new Date(Date.UTC(a, mes - 1, d));
  if (utc.getUTCDate() !== d || utc.getUTCMonth() !== mes - 1) return null;
  return new Date(`${m[3]}-${m[2]}-${m[1]}T23:59:59-04:00`);
}

/** Schema de uma linha da relação de veículos. Mensagens em pt-BR para a lista de erros. */
export function linhaRelacaoVeiculosSchema(filiais: readonly string[], hoje: Date) {
  const conhecidas = new Set(filiais.map(semAcento));
  return z
    .object({
      PLACA: placaSchema,
      FILIAL: z
        .string()
        .trim()
        .refine((f) => conhecidas.has(semAcento(f)), {
          error: (i) => `Filial "${String(i.input)}" não existe no cadastro`,
        }),
      CONDUTOR: z.string().trim(),
      CNH: z.string().trim(),
      VALIDADE: z.string().trim(),
      'TIPO FROTA': z.enum(TIPOS_FROTA_PLANILHA, {
        error: (i) => `Tipo de frota "${String(i.input)}" desconhecido`,
      }),
      USO: z.enum(USOS_PLANILHA, { error: 'Uso deve ser INDIVIDUAL ou USO COLETIVO' }),
    })
    .superRefine((l, ctx) => {
      if (l.USO === 'USO COLETIVO') return;
      const erro = (path: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message });
      if (!l.CONDUTOR || l.CONDUTOR === SEM_CONDUTOR)
        return erro('CONDUTOR', 'Uso individual sem condutor');
      if (!/^\d{11}$/.test(l.CNH)) return erro('CNH', 'CNH deve ter 11 dígitos');
      const validade = lerDataBr(l.VALIDADE);
      if (!validade) return erro('VALIDADE', 'Validade da CNH inválida');
      if (validade < hoje) erro('VALIDADE', `CNH ${mascararCnh(l.CNH)} vencida em ${l.VALIDADE}`);
    });
}

/** Valida as linhas (a 1ª linha da planilha é o cabeçalho, então os dados começam na 2). */
export function validarRelacaoVeiculos(
  linhas: LinhaRelacaoVeiculos[],
  filiais: readonly string[],
  hoje: Date,
): ContadoresImportacao & { erros: ErroImportacao[] } {
  const schema = linhaRelacaoVeiculosSchema(filiais, hoje);
  const vistas = new Set<string>();
  const erros: ErroImportacao[] = [];
  let validas = 0;
  let duplicadas = 0;
  linhas.forEach((l, i) => {
    const r = schema.safeParse(l);
    if (!r.success) {
      erros.push({
        linha: i + 2,
        chave: l.PLACA || '(vazia)',
        mensagem: r.error.issues[0]!.message,
      });
      return;
    }
    if (vistas.has(r.data.PLACA)) {
      duplicadas++;
      return;
    }
    vistas.add(r.data.PLACA);
    validas++;
  });
  return { validas, comErro: erros.length, duplicadas, erros };
}

async function previaVeiculos(): Promise<PreviaImportacao> {
  const filiais = (await listarFiliais()).map((f) => f.cidade);
  const linhas = PLANILHA_VEICULOS.map(
    (l) =>
      Object.fromEntries(
        COLUNAS_RELACAO_VEICULOS.map((c, i) => [c, l[i]!]),
      ) as LinhaRelacaoVeiculos,
  );
  const { erros, ...contadores } = validarRelacaoVeiculos(linhas, filiais, AGORA);
  return {
    fonte: 'veiculos',
    titulo: 'Importar relação de veículos',
    arquivo: 'relacao_veiculos_amazonia.xlsx (aba Amazônia Máquinas)',
    totalLinhas: linhas.length,
    enviadoPor: 'Ana Ribeiro',
    enviadoEm: '28/11 09:30',
    layouts: [],
    layout: null,
    etapas: ETAPAS_ARQUIVO('colunas da planilha'),
    mapeamento: MAPA_RELACAO,
    contadores,
    erros,
    observacao: 'Prévia com dados simulados. O importador real virá da API.',
    simulado: true,
  };
}

// --- Orçamento (planilha "Custo Operacional") -------------------------------------------

export const COLUNAS_ORCAMENTO = ['ÁREA', 'CONTA', 'MÊS', 'PREVISTO'] as const;
export type LinhaOrcamento = Record<(typeof COLUNAS_ORCAMENTO)[number], string>;
const CONTAS_ORCAMENTO = ['COMBUSTÍVEL', 'LOCAÇÃO'] as const;

export const linhaOrcamentoSchema = z.object({
  ÁREA: z.enum(AREAS_ORCAMENTO, {
    error: (i) => `Área "${String(i.input)}" não existe no orçamento`,
  }),
  CONTA: z.enum(CONTAS_ORCAMENTO, { error: 'Conta deve ser COMBUSTÍVEL ou LOCAÇÃO' }),
  MÊS: z.string().regex(/^(0[1-9]|1[0-2])\/\d{4}$/, 'Mês deve ser mm/aaaa'),
  PREVISTO: z
    .string()
    .transform((v) => Number(v.replace(/\./g, '').replace(',', '.')))
    .pipe(
      z
        .number({ error: 'Valor previsto inválido' })
        .refine(Number.isFinite, 'Valor previsto inválido')
        .nonnegative('Valor previsto negativo'),
    ),
});

export function validarOrcamento(
  linhas: LinhaOrcamento[],
): ContadoresImportacao & { erros: ErroImportacao[] } {
  const vistas = new Set<string>();
  const erros: ErroImportacao[] = [];
  let validas = 0;
  let duplicadas = 0;
  linhas.forEach((l, i) => {
    const r = linhaOrcamentoSchema.safeParse(l);
    const chave = `${l.ÁREA} · ${l.CONTA}`;
    if (!r.success) {
      erros.push({ linha: i + 2, chave, mensagem: r.error.issues[0]!.message });
      return;
    }
    const id = `${r.data.ÁREA}|${r.data.CONTA}|${r.data.MÊS}`;
    if (vistas.has(id)) {
      duplicadas++;
      return;
    }
    vistas.add(id);
    validas++;
  });
  return { validas, comErro: erros.length, duplicadas, erros };
}

const valorBr = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function previaOrcamento(): Promise<PreviaImportacao> {
  const { linhas: orcado } = await obterOrcadoRealizado('mes');
  const linhas: LinhaOrcamento[] = orcado.flatMap((l) => [
    {
      ÁREA: l.area,
      CONTA: 'COMBUSTÍVEL',
      MÊS: '11/2026',
      PREVISTO: valorBr(l.combustivel.previsto),
    },
    { ÁREA: l.area, CONTA: 'LOCAÇÃO', MÊS: '11/2026', PREVISTO: valorBr(l.locacao.previsto) },
  ]);
  linhas.push(
    { ÁREA: 'Logística', CONTA: 'COMBUSTÍVEL', MÊS: '11/2026', PREVISTO: '1.800,00' },
    { ÁREA: 'Peças', CONTA: 'LOCAÇÃO', MÊS: '11/2026', PREVISTO: '-9.300,00' },
    { ÁREA: 'Serviços', CONTA: 'COMBUSTÍVEL', MÊS: '11/2026', PREVISTO: '31.500,00' },
    { ÁREA: 'ADM', CONTA: 'MANUTENÇÃO', MÊS: '11/2026', PREVISTO: '700,00' },
  );
  const { erros, ...contadores } = validarOrcamento(linhas);
  return {
    fonte: 'orcamento',
    titulo: 'Importar orçamento (Custo Operacional)',
    arquivo: 'custo_operacional_2026.xlsx (aba Novembro)',
    totalLinhas: linhas.length,
    enviadoPor: 'Beatriz Costa',
    enviadoEm: '05/11 08:15',
    layouts: [],
    layout: null,
    etapas: ETAPAS_ARQUIVO('colunas da planilha'),
    mapeamento: [
      { coluna: 'ÁREA', campo: 'orcamento.area', regra: AREAS_ORCAMENTO.join(', ') },
      { coluna: 'CONTA', campo: 'orcamento.conta', regra: CONTAS_ORCAMENTO.join(' ou ') },
      { coluna: 'MÊS', campo: 'orcamento.competencia', regra: 'mm/aaaa' },
      { coluna: 'PREVISTO', campo: 'orcamento.previsto', regra: 'R$ ≥ 0, vírgula decimal' },
    ],
    contadores,
    erros,
    observacao:
      'Prévia com dados simulados. O previsto alimenta o bloco orçado × realizado do painel; o importador real virá da API.',
    simulado: true,
  };
}

/** Prévia da importação de uma fonte (POST /importacoes/previa?fonte=&layout=). */
export async function obterPreviaImportacao(
  fonte: IdFonte = 'rastreador',
  layout?: string,
): Promise<PreviaImportacao> {
  switch (fonte) {
    case 'prime':
      return previaPrime();
    case 'locadora':
      return previaLocadora();
    case 'multas':
      return previaMultas();
    case 'veiculos':
      return previaVeiculos();
    case 'orcamento':
      return previaOrcamento();
    default:
      return previaRastreador(layout ?? 'mobi7');
  }
}
