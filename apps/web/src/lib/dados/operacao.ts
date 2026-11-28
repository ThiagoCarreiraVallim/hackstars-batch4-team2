// Operação: chamados (F08) e o fluxo do condutor no /campo (F03, F04, I12). Mock: dados
// SIMULADOS validados com os schemas zod de @frota/domain. Troca futura: API (ADR 0002).
import { chamadoSchema, type Chamado, type POSICOES_FOTO } from '@frota/domain';
import type { Tom } from '@frota/ui';
import { AGORA, JOAO_ID } from './__fixtures__/frota';
import { listarVeiculos } from './veiculos';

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

export interface ChamadoLinha extends Chamado {
  numero: number;
  placa: string | null;
  filial: string | null;
  /** Horas restantes de SLA (negativo = estourado). */
  slaRestante: number;
}

const CHAMADOS_BRUTOS = [
  {
    n: 312,
    placa: 'QBX4F21',
    canal: 'formulario',
    categoria: 'Luz de injeção acesa',
    prioridade: 'alta',
    status: 'em_andamento',
    sla: 48,
    resp: 'Oficina credenciada Localiza',
    desc: 'Luz de injeção acesa no painel desde 26/11. Encaminhado pela regra do contrato.',
    abertoHa: 53,
  },
  {
    n: 318,
    placa: 'RAC2J09',
    canal: 'whatsapp',
    categoria: 'Rastreador sem sinal',
    prioridade: 'media',
    status: 'aberto',
    sla: 72,
    resp: null,
    desc: 'Rastreador SigaSul sem posição há 3 dias.',
    abertoHa: 20,
  },
  {
    n: 319,
    placa: 'RAA8B13',
    canal: 'web',
    categoria: 'Abastecimento suspeito',
    prioridade: 'alta',
    status: 'aguardando',
    sla: 24,
    resp: 'Ana Ribeiro',
    desc: '78 L num tanque de 55 L em Sorriso. Aguardando explicação do condutor.',
    abertoHa: 30,
  },
  {
    n: 320,
    placa: 'QCT7H44',
    canal: 'whatsapp',
    categoria: 'Pneu furado',
    prioridade: 'critica',
    status: 'aberto',
    sla: 8,
    resp: null,
    desc: 'Pneu traseiro direito furado na BR-364, condutor aguardando no local.',
    abertoHa: 2,
  },
  {
    n: 305,
    placa: null,
    canal: 'web',
    categoria: 'Acesso ao app',
    prioridade: 'baixa',
    status: 'resolvido',
    sla: 72,
    resp: 'TI',
    desc: 'Condutor novo sem acesso ao /campo.',
    abertoHa: 120,
  },
] as const;

let chamadosCache: ChamadoLinha[] | undefined;
const fechado = (c: ChamadoLinha) => (c.status === 'resolvido' || c.status === 'cancelado' ? 1 : 0);

export async function listarChamados(filtro: { status?: string } = {}): Promise<ChamadoLinha[]> {
  if (!chamadosCache) {
    const veiculos = await listarVeiculos();
    chamadosCache = CHAMADOS_BRUTOS.map((c) => {
      const v = c.placa ? veiculos.find((x) => x.placa === c.placa) : undefined;
      const chamado = chamadoSchema.parse({
        id: idFixo(c.n),
        veiculoId: v?.id ?? null,
        abertoPor: v?.condutor ?? 'Gestão de frota',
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
        placa: v?.placa ?? null,
        filial: v?.filial ?? null,
        slaRestante: c.sla - c.abertoHa,
      };
    }).sort((a, b) => fechado(a) - fechado(b) || a.slaRestante - b.slaRestante);
  }
  return chamadosCache.filter((c) => !filtro.status || c.status === filtro.status);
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
      { titulo: 'Último checklist concluído', meta: '21/11 07:58 · 8 fotos' },
    ],
    chamadoAberto: '#312 em andamento',
    simulado: true,
  };
}

export interface PassoFoto {
  posicao: (typeof POSICOES_FOTO)[number] | 'interior';
  titulo: string;
  dica: string;
}

/** As 8 fotos guiadas do checklist (M2). */
export const PASSOS_FOTO: PassoFoto[] = [
  {
    posicao: 'frente',
    titulo: 'Frente com a placa',
    dica: 'Afaste uns 3 passos; a placa precisa aparecer inteira.',
  },
  {
    posicao: 'lateral_esquerda',
    titulo: 'Lateral esquerda',
    dica: 'Pegue o carro todo, da roda da frente à de trás.',
  },
  { posicao: 'traseira', titulo: 'Traseira', dica: 'Mostre a placa e o para-choque.' },
  {
    posicao: 'lateral_direita',
    titulo: 'Lateral direita',
    dica: 'Pegue o carro todo, da roda da frente à de trás.',
  },
  {
    posicao: 'painel_hodometro',
    titulo: 'Painel ligado',
    dica: 'Ligue o carro; o km e as luzes precisam aparecer.',
  },
  { posicao: 'pneus', titulo: 'Pneus', dica: 'Um pneu da frente, de perto, mostrando o desgaste.' },
  { posicao: 'para_brisa', titulo: 'Para-brisa', dica: 'De fora, mostrando trincas ou pedrinhas.' },
  { posicao: 'interior', titulo: 'Interior', dica: 'Bancos e assoalho, da porta do motorista.' },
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

export interface Conclusao {
  placa: string;
  km: { foto: number; digitado: number; prime: number; rastreador: number; tolerancia: number };
  luzes: { acesa: string; apagadas: string; chamado: string };
  itens: { rotulo: string; ok: boolean }[];
  liberacao: { etapa: string; hora: string }[];
  proximoAviso: string;
  simulado: true;
}

export async function obterConclusao(): Promise<Conclusao> {
  return {
    placa: 'QBX-4F21',
    km: { foto: 84_318, digitado: 84_312, prime: 84_290, rastreador: 84_322, tolerancia: 50 },
    luzes: {
      acesa: 'injeção eletrônica',
      apagadas: 'Óleo, bateria e freio apagadas',
      chamado: '#312',
    },
    itens: [
      { rotulo: 'Faróis', ok: true },
      { rotulo: 'Lanternas', ok: true },
      { rotulo: 'Pneus', ok: true },
      { rotulo: 'Estepe', ok: true },
      { rotulo: 'Freio', ok: true },
      { rotulo: 'Limpador', ok: true },
      { rotulo: 'Buzina', ok: true },
      { rotulo: 'Cintos', ok: true },
      { rotulo: 'Extintor', ok: true },
      { rotulo: 'Triângulo', ok: true },
      { rotulo: 'Nível de óleo', ok: true },
      { rotulo: 'Água', ok: true },
      { rotulo: 'Documento', ok: true },
      { rotulo: 'Limpeza', ok: true },
    ],
    liberacao: [
      { etapa: 'Assinatura registrada', hora: '07:44' },
      { etapa: 'Checklist enviado com hash', hora: '07:44' },
      { etapa: 'Prime: desbloqueio pedido', hora: '07:44' },
      { etapa: 'Cartão liberado', hora: '07:45' },
    ],
    proximoAviso: 'Próximo aviso: quarta, 03/12, às 17:00 (véspera do vencimento)',
    simulado: true,
  };
}

export interface Passagem {
  placa: string;
  entrega: { nome: string; cnh: string };
  recebe: { nome: string; cnh: string; cnhValida: boolean };
  etapas: { id: string; rotulo: string }[];
  km: number;
  combustivel: string;
  simulado: true;
}

export async function obterPassagem(): Promise<Passagem> {
  return {
    placa: 'QBX-4F21',
    entrega: { nome: 'João Pereira', cnh: '*******4821' },
    recebe: { nome: 'Marcos Lima', cnh: '*******1937', cnhValida: true },
    etapas: [
      { id: 'quem', rotulo: 'Quem' },
      { id: 'fotos', rotulo: '4 fotos' },
      { id: 'estado', rotulo: 'Km e dano' },
      { id: 'assinaturas', rotulo: 'Assinaturas' },
    ],
    km: 84_318,
    combustivel: '3/4',
    simulado: true,
  };
}
