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
  situacao: string;
  tom: Tom;
}

export interface AlertaDados {
  id: string;
  tipo: 'rastreador_mudo' | 'abastecimento_sem_km' | 'hodometro_volta' | 'arquivo_atrasado';
  rotulo: string;
  tom: Tom;
  texto: string;
  meta: string;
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
        texto: 'QBX-4F21 com liberação de emergência de 40 L até 18:00 (aprovada por Carla Mendes)',
        origem: 'prime',
        origemTexto: 'auditoria',
        href: '/veiculos/QBX4F21',
      },
      {
        id: 'multa',
        rotulo: 'Prazo',
        tom: 'atencao',
        funcionalidade: 'F10 · I12',
        texto:
          'Multa AIT 4471-22: indicar condutor até 30/11 (sugerido Marcos Lima pelo período de posse)',
        origem: 'ia',
        origemTexto: 'aguardando revisão',
        href: '/veiculos/QBX4F21',
      },
      {
        id: 'cnh',
        rotulo: 'Vencimento',
        tom: 'info',
        funcionalidade: 'F12',
        texto: '4 CNHs vencem nos próximos 30 dias',
        origem: 'manual',
        href: '/veiculos',
      },
    ],
    semDigitacao: 0.91,
    fontes: [
      {
        nome: 'Prime (abastecimento)',
        origem: 'prime',
        cobertura: 0.99,
        situacao: 'há 12 min',
        tom: 'sucesso',
      },
      {
        nome: 'Mobi7 (rastreador)',
        origem: 'mobi7',
        cobertura: 0.94,
        situacao: 'hoje 06:00',
        tom: 'sucesso',
      },
      {
        nome: 'SigaSul (rastreador)',
        origem: 'sigasul',
        cobertura: 0.81,
        situacao: 'atrasado 1 dia',
        tom: 'atencao',
      },
      {
        nome: 'Faturas e NF-e',
        origem: 'xml',
        cobertura: 0.88,
        situacao: '41 XML · 6 PDF',
        tom: 'sucesso',
      },
      {
        nome: 'Checklists',
        origem: 'checklist',
        cobertura: 0.84,
        situacao: '109 de 130',
        tom: 'atencao',
      },
    ],
    alertas: [
      {
        id: 'a1',
        tipo: 'rastreador_mudo',
        rotulo: 'Rastreador mudo',
        tom: 'critico',
        texto: 'RAC-2J09 sem posição há 3 dias (Lucas do Rio Verde)',
        meta: 'SigaSul · desde 25/11',
      },
      {
        id: 'a2',
        tipo: 'abastecimento_sem_km',
        rotulo: 'Sem km',
        tom: 'atencao',
        texto: 'RAA-8B13: 78 L sem km rodado no rastreador',
        meta: 'Prime × Mobi7 · 27/11',
      },
      {
        id: 'a3',
        tipo: 'hodometro_volta',
        rotulo: 'Hodômetro volta',
        tom: 'atencao',
        texto: 'QCT-7H44: 97.540 km depois de 97.910 km',
        meta: 'Prime · 26/11',
      },
      {
        id: 'a4',
        tipo: 'arquivo_atrasado',
        rotulo: 'Arquivo atrasado',
        tom: 'info',
        texto: 'CSV SigaSul de 27/11 não chegou',
        meta: 'esperado 06:00',
      },
    ],
    simulado: true,
  };
}

const placaComHifen = (p: string) => `${p.slice(0, 3)}-${p.slice(3)}`;

export interface Telao {
  placa: string;
  modelo: string;
  checklistUrl: string;
  etapas: { id: string; rotulo: string }[];
  antes: { prime: 'BLOQUEADO'; checklistsEmDia: string; bloqueados: number };
  depois: { prime: 'LIBERADO'; checklistsEmDia: string; bloqueados: number };
  simulado: true;
}

export async function obterTelao(): Promise<Telao> {
  return {
    placa: 'QBX-4F21',
    modelo: 'Toyota Hilux 4x4 · Localiza · Sinop',
    checklistUrl: '/campo/checklist?veiculo=QBX4F21',
    etapas: [
      { id: 'qr', rotulo: 'QR lido' },
      { id: 'fotos', rotulo: 'Fotos validadas' },
      { id: 'assinatura', rotulo: 'Assinatura' },
      { id: 'liberacao', rotulo: 'Liberado no Prime' },
    ],
    antes: { prime: 'BLOQUEADO', checklistsEmDia: '84%', bloqueados: 3 },
    depois: { prime: 'LIBERADO', checklistsEmDia: '85%', bloqueados: 2 },
    simulado: true,
  };
}

export interface LinhaAntesDepois {
  tema: string;
  antes: string;
  depois: string;
  ganho: string;
}

export async function obterAntesDepois(): Promise<LinhaAntesDepois[]> {
  return [
    {
      tema: 'Checklist semanal',
      antes: 'Papel e foto no WhatsApp; 53% em dia',
      depois: 'PWA com foto validada; 84% em dia',
      ganho: '↑ 31 pp',
    },
    {
      tema: 'Fechamento mensal',
      antes: '2 h 40 min, planilha à mão',
      depois: '12 min, NF-e lida do XML',
      ganho: '−2 h 28 min',
    },
    {
      tema: 'Bloqueio no Prime',
      antes: 'Manual, quando alguém lembra',
      depois: 'Automático com aviso na véspera',
      ganho: '100% dos vencidos',
    },
    {
      tema: 'Km sem OS',
      antes: 'Ninguém cruzava',
      depois: 'Conciliação diária rastreador × OS',
      ganho: 'R$ 3.210,00/mês',
    },
    {
      tema: 'Cobrança da locadora',
      antes: 'Paga sem contestar',
      depois: 'Dossiê com hash e posse',
      ganho: 'R$ 4.380,00 contestados',
    },
    {
      tema: 'Origem do dado',
      antes: 'Planilhas soltas',
      depois: '91% consolidado sem digitação',
      ganho: 'fonte e hora em cada número',
    },
  ];
}
