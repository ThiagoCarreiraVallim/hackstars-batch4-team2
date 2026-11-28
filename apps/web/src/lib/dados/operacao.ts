// Operação: chamados (F08) e o fluxo do condutor no /campo (F03, F04, I12). Mock: dados
// SIMULADOS validados com os schemas zod de @frota/domain. Troca futura: API (ADR 0002).
import { chamadoSchema, mascararCnh, type Chamado, type POSICOES_FOTO } from '@frota/domain';
import type { Tom } from '@frota/ui';
import { AGORA, JOAO_ID } from './__fixtures__/frota';
import { CONTRATO_ROTULOS, listarVeiculos } from './veiculos';

const h = (horasAtras: number) => new Date(AGORA.getTime() - horasAtras * 3_600_000);

/** Gera UUID v4 estável a partir de um número (só para fixtures). */
const idFixo = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const STATUS_CHAMADO: Record<Chamado['status'], { rotulo: string; tom: Tom }> = {
  aberto: { rotulo: 'Aberto', tom: 'info' },
  em_andamento: { rotulo: 'Em andamento', tom: 'atencao' },
  aguardando: { rotulo: 'Aguardando', tom: 'neutro' },
  resolvido: { rotulo: 'Resolvido', tom: 'sucesso' },
  cancelado: { rotulo: 'Cancelado', tom: 'neutro' },
};

export const PRIORIDADE_CHAMADO: Record<Chamado['prioridade'], { rotulo: string; tom: Tom }> = {
  baixa: { rotulo: 'Baixa', tom: 'neutro' },
  media: { rotulo: 'Média', tom: 'info' },
  alta: { rotulo: 'Alta', tom: 'atencao' },
  critica: { rotulo: 'Crítica', tom: 'critico' },
};

/** Colunas do quadro da gestão (D6), derivadas do status. */
export const COLUNAS_CHAMADO = [
  { id: 'novo', rotulo: 'Novo', status: ['aberto'] },
  { id: 'andamento', rotulo: 'Em andamento', status: ['em_andamento'] },
  { id: 'terceiro', rotulo: 'Aguardando terceiro', status: ['aguardando'] },
  { id: 'resolvido', rotulo: 'Resolvido', status: ['resolvido', 'cancelado'] },
] as const satisfies readonly { id: string; rotulo: string; status: Chamado['status'][] }[];

export type ColunaChamado = (typeof COLUNAS_CHAMADO)[number]['id'];

export const GRUPOS_CHAMADO = ['Pneus', 'Manutenção', 'Danos', 'Abastecimento', 'Multas'] as const;

export interface ChamadoLinha extends Chamado {
  numero: number;
  titulo: string;
  placa: string | null;
  filial: string | null;
  coluna: ColunaChamado;
  /** Prazo em texto curto, como no quadro ("responder em 30 min"). */
  prazo: string;
  /** Horas restantes de SLA (negativo = estourado). */
  slaRestante: number;
}

// Mensagens como chegaram (WhatsApp ou app). `categoria` é a sugestão da IA, confirmada pela
// gestão (R10). Dados simulados, iguais ao artboard D6.
const CHAMADOS_BRUTOS = [
  {
    n: 318,
    placa: 'QBX4F21',
    filial: 'Sinop',
    canal: 'whatsapp',
    titulo: 'Pneu furado na estrada para Cláudia',
    categoria: 'Pneus',
    prioridade: 'alta',
    status: 'aberto',
    sla: 1,
    prazo: 'responder em 30 min',
    resp: 'Ana Ribeiro',
    por: 'João Pereira',
    desc: 'bom dia, furou o pneu trazeiro aqui perto de claudia, o estepe ta murcho tb. tô com o cliente esperando',
    abertoHa: 0.2,
  },
  {
    n: 317,
    placa: 'RAA8B13',
    filial: 'Sorriso',
    canal: 'formulario',
    titulo: 'Vidro trincado após pedra na BR-163',
    categoria: 'Danos',
    prioridade: 'media',
    status: 'aberto',
    sla: 48,
    prazo: 'até 29/11 18:00',
    resp: null,
    por: 'Marcos Lima',
    desc: 'Pedra bateu no para-brisa, trincou uns 10 cm no canto do passageiro. Foto anexada.',
    abertoHa: 20,
  },
  {
    n: 316,
    placa: 'RBF5C30',
    filial: 'Lucas do Rio Verde',
    canal: 'whatsapp',
    titulo: 'Dúvida sobre cartão de abastecimento',
    categoria: 'Abastecimento',
    prioridade: 'baixa',
    status: 'aberto',
    sla: 72,
    prazo: 'até 30/11',
    resp: null,
    por: 'Paula Souza',
    desc: 'o cartão do prime pediu senha nova, como faço?',
    abertoHa: 23,
  },
  {
    n: 312,
    placa: 'QBX4F21',
    filial: 'Sinop',
    canal: 'formulario',
    titulo: 'Luz de injeção acesa',
    categoria: 'Manutenção',
    prioridade: 'media',
    status: 'em_andamento',
    sla: 48,
    prazo: 'até 28/11 09:15',
    resp: 'Oficina credenciada Localiza',
    por: 'João Pereira',
    desc: 'Acendeu a luz da injeção, carro tá normal mas fiquei com medo.',
    abertoHa: 53,
  },
  {
    n: 309,
    placa: 'QCT7H44',
    filial: 'Cuiabá',
    canal: 'whatsapp',
    titulo: 'Veículo bloqueado no posto',
    categoria: 'Abastecimento',
    prioridade: 'alta',
    status: 'em_andamento',
    sla: 8,
    prazo: 'responder em 30 min',
    resp: 'Ana Ribeiro',
    por: 'Rafael Dias',
    desc: 'não consegui abastecer, falou que tá bloqueado',
    abertoHa: 7,
  },
  {
    n: 305,
    placa: 'QDE1K77',
    filial: 'Nova Mutum',
    canal: 'formulario',
    titulo: 'Revisão 60 mil km agendada',
    categoria: 'Manutenção',
    prioridade: 'media',
    status: 'aguardando',
    sla: 168,
    prazo: 'aguardando Localiza',
    resp: 'Localiza',
    por: 'Carla Nunes',
    desc: 'Painel avisando revisão.',
    abertoHa: 148,
  },
  {
    n: 301,
    placa: 'RCK3E58',
    filial: 'Porto dos Gaúchos',
    canal: 'whatsapp',
    titulo: 'Troca de 2 pneus pela franquia',
    categoria: 'Pneus',
    prioridade: 'baixa',
    status: 'aguardando',
    sla: 240,
    prazo: 'aguardando rede de pneus',
    resp: 'Rede de pneus parceira',
    por: 'Diego Alves',
    desc: 'pneus da frente carecas',
    abertoHa: 198,
  },
  {
    n: 298,
    placa: 'QAH9D02',
    filial: 'Tapurah',
    canal: 'web',
    titulo: 'Multa: indicar condutor',
    categoria: 'Multas',
    prioridade: 'media',
    status: 'resolvido',
    sla: 72,
    prazo: 'resolvido em 3 h',
    resp: 'Ana Ribeiro',
    por: 'Gestão de frota',
    desc: 'Chegou notificação de multa.',
    abertoHa: 220,
  },
  {
    n: 296,
    placa: 'RAC2J09',
    filial: 'Lucas do Rio Verde',
    canal: 'whatsapp',
    titulo: 'Bateria arriada na fazenda',
    categoria: 'Manutenção',
    prioridade: 'alta',
    status: 'resolvido',
    sla: 8,
    prazo: 'resolvido em 2 h',
    resp: 'Ana Ribeiro',
    por: 'Lucas Mota',
    desc: 'carro não liga',
    abertoHa: 240,
  },
] as const;

let chamadosCache: ChamadoLinha[] | undefined;
const fechado = (c: ChamadoLinha) => (c.coluna === 'resolvido' ? 1 : 0);
const colunaDe = (s: Chamado['status']): ColunaChamado =>
  COLUNAS_CHAMADO.find((c) => (c.status as readonly string[]).includes(s))!.id;

export async function listarChamados(
  filtro: { status?: string; grupo?: string } = {},
): Promise<ChamadoLinha[]> {
  if (!chamadosCache) {
    const veiculos = await listarVeiculos();
    chamadosCache = CHAMADOS_BRUTOS.map((c) => {
      const v = veiculos.find((x) => x.placa === c.placa);
      const chamado = chamadoSchema.parse({
        id: idFixo(c.n),
        veiculoId: v?.id ?? null,
        abertoPor: c.por,
        canal: c.canal,
        categoria: c.categoria,
        prioridade: c.prioridade,
        status: c.status,
        slaHoras: c.sla,
        responsavel: c.resp,
        descricao: c.desc,
        abertoEm: h(c.abertoHa),
      });
      return {
        ...chamado,
        numero: c.n,
        titulo: c.titulo,
        placa: v?.placa ?? c.placa,
        filial: v?.filial ?? c.filial,
        coluna: colunaDe(chamado.status),
        prazo: c.prazo,
        slaRestante: Math.round(c.sla - c.abertoHa),
      };
    }).sort((a, b) => fechado(a) - fechado(b) || a.slaRestante - b.slaRestante);
  }
  return chamadosCache.filter(
    (c) =>
      (!filtro.status || c.status === filtro.status) &&
      (!filtro.grupo || c.categoria === filtro.grupo),
  );
}

/** Inclui um chamado novo no quadro (mock em memória). A API fará o POST /chamados. */
export async function incluirChamado(chamado: ChamadoLinha): Promise<void> {
  await listarChamados();
  chamadosCache!.unshift(chamado);
}

/** Próximo número de chamado (o maior existente + 1). */
export async function proximoNumeroChamado(): Promise<number> {
  return Math.max(...(await listarChamados()).map((c) => c.numero)) + 1;
}

/** Só para testes: volta o quadro para os chamados de exemplo. */
export function reiniciarChamados(): void {
  chamadosCache = undefined;
}

export interface ResumoChamados {
  abertos: number;
  primeiraResposta: string;
  dentroDoPrazo: string;
  causaMaisComum: string;
  simulado: true;
}

/** KPIs do topo do quadro. Tempo de resposta e prazo vêm do histórico simulado. */
export async function obterResumoChamados(): Promise<ResumoChamados> {
  const todos = await listarChamados();
  const contagem = new Map<string, number>();
  for (const c of todos) contagem.set(c.categoria, (contagem.get(c.categoria) ?? 0) + 1);
  const [causa] = [...contagem].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]!;
  return {
    abertos: todos.filter((c) => c.coluna !== 'resolvido').length,
    primeiraResposta: '38 min',
    dentroDoPrazo: '91%',
    causaMaisComum: causa,
    simulado: true,
  };
}
// --- /campo -----------------------------------------------------------------------------

export type CenarioDemo = 'vespera' | 'bloqueio';

export interface InicioCampo {
  condutor: { id: string; primeiroNome: string; filial: string; departamento: string };
  veiculo: { placa: string; descricao: string; km: number };
  dataTexto: string;
  cartao: { tom: Tom; selo: string; titulo: string; texto: string };
  bloqueado: boolean;
  avisos: { titulo: string; meta: string }[];
  chamadoAberto: string;
  simulado: true;
}

export async function obterInicioCampo(cenario: CenarioDemo = 'vespera'): Promise<InicioCampo> {
  const bloqueado = cenario === 'bloqueio';
  return {
    condutor: { id: JOAO_ID, primeiroNome: 'João', filial: 'Sinop', departamento: 'Serviços' },
    veiculo: { placa: 'QBX-4F21', descricao: 'Picape 4x4 · Localiza', km: 84_290 },
    dataTexto: bloqueado ? 'sexta, 28/11' : 'quarta, 26/11',
    cartao: bloqueado
      ? {
          tom: 'critico',
          selo: 'Cartão bloqueado',
          titulo: 'Abastecimento bloqueado no Prime',
          texto: 'O checklist da semana venceu ontem (27/11). Faça agora para liberar o cartão.',
        }
      : {
          tom: 'atencao',
          selo: 'Vence amanhã',
          titulo: 'Cartão liberado até amanhã, 27/11',
          texto: 'Faça o checklist até amanhã para o cartão não ser bloqueado no Prime.',
        },
    bloqueado,
    avisos: [
      { titulo: 'Aviso no WhatsApp: checklist vence amanhã', meta: '26/11 17:00 · enviado' },
      ...(bloqueado
        ? [{ titulo: 'Cartão bloqueado no Prime', meta: '28/11 07:10 · automático' }]
        : []),
      { titulo: 'Último checklist concluído', meta: '21/11 07:58 · 5 fotos' },
    ],
    chamadoAberto: '#312 em andamento',
    simulado: true,
  };
}

/** Veículo identificado pelo QR (ou pela placa digitada) no início do /campo (V2-M1). */
export interface LeituraQr {
  placa: string;
  descricao: string;
  /** O condutor da sessão é o condutor desta semana? */
  condutorDaSemana: boolean;
  lidoEm: string;
  ultimoChecklist: string;
  simulado: true;
}

/**
 * GET /veiculos/qr/:codigo. Na demo o "código" é a placa (o QR real é dinâmico, muda a cada
 * leitura, para foto do adesivo não servir). Placa fora da frota devolve null.
 */
export async function lerQrVeiculo(codigo: string): Promise<LeituraQr | null> {
  const placa = codigo.replace(/[\s-]/g, '').toUpperCase();
  const v = (await listarVeiculos()).find((x) => x.placa === placa);
  if (!v) return null;
  return {
    placa: v.placa,
    descricao: `${v.marca} ${v.modelo} · ${CONTRATO_ROTULOS[v.contrato]} · filial ${v.filial}`,
    condutorDaSemana: v.placa === 'QBX4F21',
    lidoEm: '07:41 · GPS gravado',
    ultimoChecklist: '21/11 · 5 fotos',
    simulado: true,
  };
}

/** Foto da mesma posição no checklist anterior, mostrada ao fundo da moldura (V2-M2). */
export interface FotoAnterior {
  data: string;
  /** URL da foto; null no mock (a tela desenha o contorno do veículo). */
  url: string | null;
  simulado: true;
}

/** GET /veiculos/:placa/checklists/anterior/fotos/:posicao. */
export async function obterFotoAnterior(
  placa: string,
  posicao: (typeof POSICOES_FOTO)[number],
): Promise<FotoAnterior | null> {
  if (!placa || !posicao) return null;
  return { data: '21/11', url: null, simulado: true };
}

export interface PassoFoto {
  posicao: (typeof POSICOES_FOTO)[number];
  titulo: string;
  dica: string;
}

/**
 * As 5 fotos obrigatórias do checklist semanal (C1, decisão do cliente em 28/11): 4 externas
 * e o painel. Pneus e para-brisa ficam como itens do checklist, marcados só se tiver problema.
 */
export const PASSOS_FOTO: PassoFoto[] = [
  {
    posicao: 'frente',
    titulo: 'Frente',
    dica: 'Fique a uns 3 passos, com o para-choque inteiro na moldura. A placa confirma o veículo.',
  },
  {
    posicao: 'lateral_direita',
    titulo: 'Lateral direita',
    dica: 'Fique a uns 4 passos, com as duas rodas e as portas na moldura.',
  },
  {
    posicao: 'lateral_esquerda',
    titulo: 'Lateral esquerda',
    dica: 'Fique a uns 4 passos, com as duas rodas e as portas na moldura.',
  },
  { posicao: 'traseira', titulo: 'Traseira', dica: 'Inclua a placa e as lanternas.' },
  {
    posicao: 'painel_hodometro',
    titulo: 'Painel e hodômetro',
    dica: 'Motor ligado. O km e as luzes de alerta são lidos desta foto.',
  },
];
export type QualidadeFoto = 'boa' | 'tremida' | 'escura' | 'repetida';

export interface AvaliacaoFoto {
  qualidade: QualidadeFoto;
  tom: Tom;
  titulo: string;
  texto: string;
  medidores: { rotulo: string; valor: string; ok: boolean }[];
}

/** Checagem de qualidade feita no celular, sem internet (I07). Simulada na demo. */
export function avaliarFoto(qualidade: QualidadeFoto): AvaliacaoFoto {
  const medidores = (nitidez: number, luz: number, repetida: boolean) => [
    { rotulo: 'Nitidez', valor: `${nitidez}%`, ok: nitidez >= 60 },
    { rotulo: 'Luz', valor: `${luz}%`, ok: luz >= 40 },
    { rotulo: 'Foto nova', valor: repetida ? 'igual a 21/11' : 'sim', ok: !repetida },
  ];
  switch (qualidade) {
    case 'tremida':
      return {
        qualidade,
        tom: 'atencao',
        titulo: 'Foto tremida',
        texto: 'Apoie o cotovelo e segure firme por 1 segundo.',
        medidores: medidores(38, 72, false),
      };
    case 'escura':
      return {
        qualidade,
        tom: 'atencao',
        titulo: 'Foto escura',
        texto: 'Procure um lugar com mais luz ou acenda a lanterna.',
        medidores: medidores(70, 22, false),
      };
    case 'repetida':
      return {
        qualidade,
        tom: 'critico',
        titulo: 'Parece a foto da semana passada',
        texto: 'Tire uma foto nova do veículo agora.',
        medidores: medidores(80, 70, true),
      };
    default:
      return {
        qualidade,
        tom: 'sucesso',
        titulo: 'Foto boa',
        texto: 'Nítida, com luz e nova. Pode seguir.',
        medidores: medidores(88, 76, false),
      };
  }
}

export interface ItemChecklist {
  id: string;
  rotulo: string;
}

export interface Conclusao {
  placa: string;
  km: { foto: number; digitado: number; prime: number; rastreador: number; tolerancia: number };
  luzes: { acesa: string; apagadas: string; chamado: string };
  /** Itens do checklist: o condutor marca só os que têm problema (padrão: tudo OK). */
  itens: ItemChecklist[];
  liberacao: { etapa: string; hora: string }[];
  proximoChecklist: string;
  simulado: true;
}

export const ITENS_CHECKLIST: ItemChecklist[] = [
  { id: 'pneus', rotulo: 'Pneus e estepe' },
  { id: 'para_brisa', rotulo: 'Para-brisa' },
  { id: 'farois', rotulo: 'Faróis e lanternas' },
  { id: 'limpador', rotulo: 'Limpador' },
  { id: 'oleo', rotulo: 'Nível de óleo' },
  { id: 'kit', rotulo: 'Kit de segurança' },
];

/** Lê `?problema=a,b` e devolve só ids conhecidos, sem repetir. */
export function lerProblemas(valor: string | undefined): string[] {
  const validos = new Set(ITENS_CHECKLIST.map((i) => i.id));
  return [...new Set((valor ?? '').split(',').filter((id) => validos.has(id)))];
}

/** Marca ou desmarca um item com problema e devolve o novo valor para a URL. */
export function alternarProblema(atuais: string[], id: string): string {
  return (atuais.includes(id) ? atuais.filter((x) => x !== id) : [...atuais, id]).join(',');
}

export async function obterConclusao(): Promise<Conclusao> {
  return {
    placa: 'QBX-4F21',
    km: { foto: 84_318, digitado: 84_312, prime: 84_290, rastreador: 84_316, tolerancia: 50 },
    luzes: {
      acesa: 'injeção eletrônica',
      apagadas: 'Óleo, bateria e freio apagadas',
      chamado: '#312',
    },
    itens: ITENS_CHECKLIST,
    // Decisão do cliente: o checklist concluído libera o cartão na hora, sem esperar a gestão.
    liberacao: [
      { etapa: 'Checklist assinado por você', hora: '07:44' },
      { etapa: 'Prime recebeu a liberação', hora: '07:44' },
      { etapa: 'Cartão liberado para abastecer', hora: '07:44' },
    ],
    proximoChecklist: '05/12 · aviso em 04/12 às 17:00',
    simulado: true,
  };
}
/** Peguei = começo do uso; devolvi = fim do uso; passar = entrega direto a outro condutor. */
export type ModoPassagem = 'peguei' | 'devolvi' | 'passar';

export interface CandidatoPassagem {
  id: string;
  nome: string;
  /** CNH sempre mascarada (R1). */
  cnh: string;
  validade: string;
  podeReceber: boolean;
  tom: Tom;
  selo: string;
}

export interface Passagem {
  placa: string;
  descricao: string;
  /** Quem está com o veículo agora (período de posse aberto). */
  comQuem: { nome: string; desde: string; cnh: string };
  candidatos: CandidatoPassagem[];
  fotos: string[];
  km: number;
  kmChecklist: { valor: number; quando: string };
  combustivel: string[];
  termoHash: string;
  simulado: true;
}

export const MODOS_PASSAGEM: Record<ModoPassagem, { rotulo: string; sub: string }> = {
  peguei: { rotulo: 'Peguei o veículo', sub: 'começa o seu período de uso' },
  devolvi: { rotulo: 'Devolvi o veículo', sub: 'encerra o seu período de uso' },
  passar: { rotulo: 'Passar a outro condutor', sub: 'os dois assinam no mesmo celular' },
};

/** Etapas de cada modo. Peguei e devolvi têm uma assinatura só. */
export function etapasPassagem(modo: ModoPassagem): { id: string; rotulo: string }[] {
  const comuns = [
    { id: 'fotos', rotulo: 'Fotos e km' },
    { id: 'assinaturas', rotulo: modo === 'passar' ? 'Assinaturas' : 'Assinatura' },
  ];
  return modo === 'passar' ? [{ id: 'quem', rotulo: 'Quem recebe' }, ...comuns] : comuns;
}

export async function obterPassagem(): Promise<Passagem> {
  return {
    placa: 'QBX-4F21',
    descricao: 'Picape 4x4 · Localiza · Sinop',
    comQuem: { nome: 'João Pereira', desde: '03/11', cnh: mascararCnh('73019264821') },
    candidatos: [
      {
        id: 'marcos',
        nome: 'Marcos Lima',
        cnh: mascararCnh('51820447310'),
        validade: 'válida até 08/2029',
        podeReceber: true,
        tom: 'sucesso',
        selo: 'Pode receber',
      },
      {
        id: 'rafael',
        nome: 'Rafael Souza',
        cnh: mascararCnh('60931172208'),
        validade: 'vence em 12 dias',
        podeReceber: true,
        tom: 'atencao',
        selo: 'Pode · CNH vence',
      },
      {
        id: 'paulo',
        nome: 'Paulo Henrique',
        cnh: mascararCnh('44107265517'),
        validade: 'vencida desde 02/11',
        podeReceber: false,
        tom: 'critico',
        selo: 'Não pode dirigir',
      },
    ],
    fotos: ['Frente', 'Lateral direita', 'Lateral esquerda', 'Traseira'],
    km: 84_371,
    kmChecklist: { valor: 84_318, quando: 'checklist de hoje às 07:44' },
    combustivel: ['1/4', '1/2', '3/4', 'Cheio'],
    termoHash: '7c2e…b41a',
    simulado: true,
  };
}
