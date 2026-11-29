// Cenário da demo do agente de WhatsApp: as mesmas pessoas, veículos e eventos de
// apps/agent/agent/backend/dados_simulados.json, com UUIDs fixos. Destaque: Polo RQP3E45
// (tanque de 52 L) com transação de 60 L recusada pelo Prime em 28/11 às 08:12.
// Tudo SIMULADO (simulado = true); telefones fictícios.
import type { DadosSeed } from './seed';
import { MODELO_C1_ID } from './seed-checklist';

const id = (prefixo: string, n: number) =>
  `${prefixo.padEnd(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** IDs fixos do cenário (chave = id do mock do agente). */
export const CENARIO_IDS = {
  pessoas: {
    joao: id('c0', 1),
    maria: id('c0', 2),
    carlos: id('c0', 3),
    ana: id('c0', 4),
    lucas: id('c0', 5),
    thiago: id('c0', 6),
  },
  veiculos: {
    hilux: id('c1', 1),
    strada: id('c1', 2),
    s10: id('c1', 3),
    toro: id('c1', 4),
    polo: id('c1', 5),
    uno: id('c1', 6),
    oroch: id('c1', 7),
  },
} as const;

/** Segundo telefone (fictício) do João, além do principal 5566999990001. */
export const TELEFONE_EXTRA_JOAO = '+5566999990021';

export const PLACAS_CENARIO = [
  'RQX1A23',
  'SBR2C34',
  'QBF3D45',
  'RLV4E56',
  'RQP3E45',
  'SBU5F67',
  'RLO6G78',
] as const;

const dia = (iso: string) => new Date(`${iso}T12:00:00-04:00`);
const quando = (iso: string) => new Date(iso);

export function gerarCenarioDemo(base: Pick<DadosSeed, 'filiais' | 'departamentos'>) {
  const filial = (cidade: string) => {
    const f = base.filiais.find((x) => x.cidade === cidade);
    if (!f?.id) throw new Error(`Filial ${cidade} ausente no seed.`);
    return f.id;
  };
  const sinop = filial('Sinop');
  const sorriso = filial('Sorriso');
  const lucasRv = filial('Lucas do Rio Verde');
  const depto = (codigo: string) => base.departamentos.find((d) => d.codigo === codigo)!.id!;
  const P = CENARIO_IDS.pessoas;
  const V = CENARIO_IDS.veiculos;

  const pessoa = (
    pid: string,
    nome: string,
    telefone: string,
    papel: 'condutor' | 'gestor_filial' | 'gestao_frota',
    filialId: string,
    cpf: string,
    cnh: string,
    cnhValidade: string,
  ): DadosSeed['condutores'][number] => ({
    id: pid,
    nome,
    telefone,
    papel,
    filialId,
    cpf,
    cnh,
    cnhValidade: dia(cnhValidade),
    ativo: true,
    simulado: true,
  });

  const condutores = [
    pessoa(
      P.joao,
      'João Pereira da Silva',
      '5566999990001',
      'condutor',
      sinop,
      '52998224725',
      '04512345678',
      '2026-12-10',
    ),
    pessoa(
      P.maria,
      'Maria Aparecida Souza',
      '5566999990002',
      'condutor',
      sorriso,
      '11144477735',
      '07788990011',
      '2029-03-22',
    ),
    pessoa(
      P.carlos,
      'Carlos Eduardo Lima',
      '5566999990003',
      'condutor',
      sinop,
      '12345678909',
      '03322114455',
      '2027-07-01',
    ),
    pessoa(
      P.ana,
      'Ana Beatriz Rocha',
      '5566999990010',
      'gestor_filial',
      sinop,
      '98765432100',
      '05566778899',
      '2028-01-15',
    ),
    pessoa(
      P.lucas,
      'Lucas Mendes',
      '5566999990099',
      'gestao_frota',
      sinop,
      '39053344705',
      '09988776655',
      '2029-05-30',
    ),
    pessoa(
      P.thiago,
      'Thiago Vallim',
      '5566999990004',
      'condutor',
      sinop,
      '16899535009',
      '06677889900',
      '2030-08-15',
    ),
  ];

  type V = DadosSeed['veiculos'][number];
  const veiculo = (
    vid: string,
    placa: string,
    marca: string,
    modelo: string,
    ano: number,
    filialId: string,
    condutorId: string | null,
    situacao: V['situacao'],
    kmAtual: number,
    capacidadeTanqueL: number,
    combustivel: V['combustivel'],
    cartaoFinal: string,
    cartaoMotivo: string | null = null,
  ): V => ({
    id: vid,
    placa,
    marca,
    modelo,
    ano,
    filialId,
    departamentoId: depto('servicos'),
    condutorId,
    situacao,
    kmAtual,
    capacidadeTanqueL,
    combustivel,
    cartaoFinal,
    cartaoStatus: cartaoMotivo ? 'bloqueado' : 'liberado',
    cartaoMotivo,
    simulado: true,
  });

  const veiculos = [
    veiculo(
      V.hilux,
      'RQX1A23',
      'Toyota',
      'Hilux',
      2024,
      sinop,
      P.joao,
      'ativo',
      48_210,
      80,
      'diesel',
      '4821',
    ),
    veiculo(
      V.strada,
      'SBR2C34',
      'Fiat',
      'Strada',
      2023,
      sorriso,
      P.maria,
      'ativo',
      31_780,
      58,
      'flex',
      '7710',
      'checklist semanal vencido',
    ),
    veiculo(
      V.s10,
      'QBF3D45',
      'Chevrolet',
      'S10',
      2019,
      sinop,
      P.carlos,
      'manutencao',
      152_300,
      76,
      'diesel',
      '3390',
    ),
    veiculo(
      V.toro,
      'RLV4E56',
      'Fiat',
      'Toro',
      2025,
      lucasRv,
      null,
      'ativo',
      12_050,
      60,
      'diesel',
      '5512',
    ),
    veiculo(
      V.polo,
      'RQP3E45',
      'Volkswagen',
      'Polo',
      2024,
      sinop,
      P.thiago,
      'ativo',
      18_240,
      52,
      'flex',
      '5093',
    ),
    veiculo(
      V.uno,
      'SBU5F67',
      'Fiat',
      'Uno',
      2021,
      sorriso,
      null,
      'ativo',
      88_410,
      48,
      'flex',
      '6021',
    ),
    veiculo(
      V.oroch,
      'RLO6G78',
      'Renault',
      'Oroch',
      2024,
      lucasRv,
      null,
      'ativo',
      22_730,
      45,
      'flex',
      '7345',
    ),
  ];

  const contrato = (
    n: number,
    veiculoId: string,
    tipo: 'proprio' | 'localiza' | 'transamerica',
  ) => ({
    id: id('c2', n),
    veiculoId,
    tipo,
    inicio: dia('2025-01-10'),
    fim: tipo === 'proprio' ? null : dia('2027-01-10'),
    valorMensal: tipo === 'proprio' ? null : '4890.00',
    franquiaKmMensal: tipo === 'proprio' ? null : 3_000,
    franquiaPneus: tipo === 'localiza' ? 4 : null,
    simulado: true,
  });
  const contratos = [
    contrato(1, V.hilux, 'localiza'),
    contrato(2, V.strada, 'transamerica'),
    contrato(3, V.s10, 'proprio'),
    contrato(4, V.toro, 'localiza'),
    contrato(5, V.polo, 'localiza'),
    contrato(6, V.uno, 'proprio'),
    contrato(7, V.oroch, 'localiza'),
  ];

  const checklist = (
    n: number,
    veiculoId: string,
    condutorId: string,
    em: string,
    km: number,
    itensNok: string[],
  ) => ({
    id: id('c3', n),
    veiculoId,
    condutorId,
    modeloId: MODELO_C1_ID,
    modeloVersao: 1,
    realizadoEm: quando(em),
    km,
    itensNok,
    origem: 'whatsapp' as const,
    revisao: 'aprovado' as const,
    revisadoPor: 'seed',
    simulado: true,
  });
  const checklists = [
    checklist(1, V.hilux, P.joao, '2026-11-25T07:40:00-04:00', 47_950, []),
    checklist(2, V.strada, P.maria, '2026-11-12T08:10:00-04:00', 31_020, [
      'pneu dianteiro esquerdo',
    ]),
    checklist(3, V.s10, P.carlos, '2026-11-18T07:05:00-04:00', 151_900, ['suspensão']),
    checklist(4, V.polo, P.thiago, '2026-11-24T07:30:00-04:00', 17_890, []),
  ];

  type A = DadosSeed['abastecimentos'][number];
  const abastecimento = (
    n: number,
    veiculoId: string,
    condutorId: string | null,
    em: string,
    posto: string,
    cidade: string,
    litros: number,
    valor: number,
    km: number,
    combustivel: A['combustivel'],
    recusa?: Pick<A, 'motivoRecusa' | 'codigoBloqueio' | 'mensagemPrime'>,
  ): A => ({
    id: id('c4', n),
    veiculoId,
    condutorId,
    ocorridoEm: quando(em),
    posto,
    cidade,
    litros,
    valor,
    km,
    combustivel,
    status: recusa ? 'recusado' : 'aprovado',
    ...recusa,
    transacaoPrimeId: `SIM-${String(n).padStart(6, '0')}`,
    origem: 'prime',
    simulado: true,
  });
  const abastecimentos = [
    abastecimento(
      1,
      V.hilux,
      P.joao,
      '2026-11-03T17:20:00-04:00',
      'Posto Trevo',
      'Sinop',
      62.4,
      405.6,
      46_510,
      'diesel',
    ),
    abastecimento(
      2,
      V.hilux,
      P.joao,
      '2026-11-11T12:05:00-04:00',
      'Posto Trevo',
      'Sinop',
      58,
      377,
      47_120,
      'diesel',
    ),
    abastecimento(
      3,
      V.hilux,
      P.joao,
      '2026-11-19T18:40:00-04:00',
      'Posto Ipiranga BR-163',
      'Sorriso',
      60.5,
      399.3,
      47_705,
      'diesel',
    ),
    abastecimento(
      4,
      V.hilux,
      P.joao,
      '2026-11-26T09:15:00-04:00',
      'Posto Trevo',
      'Sinop',
      41.2,
      267.8,
      48_150,
      'diesel',
    ),
    abastecimento(
      5,
      V.strada,
      P.maria,
      '2026-11-05T10:00:00-04:00',
      'Posto Sorriso Centro',
      'Sorriso',
      38,
      228,
      30_880,
      'gasolina',
    ),
    abastecimento(
      6,
      V.strada,
      P.maria,
      '2026-11-10T16:30:00-04:00',
      'Posto Sorriso Centro',
      'Sorriso',
      35.5,
      213,
      31_300,
      'gasolina',
    ),
    abastecimento(
      7,
      V.polo,
      P.thiago,
      '2026-11-12T18:02:00-04:00',
      'Posto Trevo',
      'Sinop',
      38.5,
      246.02,
      17_420,
      'gasolina',
    ),
    abastecimento(
      8,
      V.polo,
      P.thiago,
      '2026-11-21T07:48:00-04:00',
      'Auto Posto Sinop Norte',
      'Sinop',
      41.2,
      263.27,
      17_910,
      'gasolina',
    ),
    abastecimento(
      9,
      V.polo,
      P.thiago,
      '2026-11-28T08:12:00-04:00',
      'Posto Trevo',
      'Sinop',
      60,
      383.4,
      18_240,
      'gasolina',
      {
        motivoRecusa: '60 L informados é mais que a capacidade do tanque do Polo (52 L)',
        codigoBloqueio: 'capacidade_tanque',
        mensagemPrime: 'CAPACIDADE DE TANQUE EXCEDIDA',
      },
    ),
  ];

  const chamados: DadosSeed['chamados'] = [
    {
      id: id('c5', 1),
      protocolo: 'OS-20261120-0001',
      veiculoId: V.hilux,
      abertoPor: P.joao,
      canal: 'whatsapp',
      categoria: 'mecanica',
      prioridade: 'media',
      status: 'em_andamento',
      slaHoras: 24,
      descricao: 'Barulho na suspensão dianteira em estrada de chão',
      abertoEm: quando('2026-11-20T08:30:00-04:00'),
      responsavel: 'Oficina Sinop Diesel',
      simulado: true,
    },
    {
      id: id('c5', 2),
      protocolo: 'OS-20261118-0001',
      veiculoId: V.s10,
      abertoPor: P.carlos,
      canal: 'formulario',
      categoria: 'mecanica',
      prioridade: 'alta',
      status: 'aguardando',
      slaHoras: 8,
      descricao: 'Amortecedor traseiro vazando',
      abertoEm: quando('2026-11-18T09:00:00-04:00'),
      responsavel: 'Oficina Sinop Diesel',
      simulado: true,
    },
    {
      id: id('c5', 3),
      protocolo: 'OS-20261028-0001',
      veiculoId: V.strada,
      abertoPor: P.maria,
      canal: 'web',
      categoria: 'pneus',
      prioridade: 'baixa',
      status: 'resolvido',
      slaHoras: 48,
      descricao: 'Pneu dianteiro esquerdo careca',
      abertoEm: quando('2026-10-28T14:00:00-04:00'),
      resolvidoEm: quando('2026-10-30T10:00:00-04:00'),
      responsavel: 'Transamérica',
      simulado: true,
    },
  ];

  const multas: DadosSeed['multas'] = [
    {
      id: id('c6', 1),
      veiculoId: V.hilux,
      condutorId: P.joao,
      dataInfracao: quando('2026-10-15T14:22:00-04:00'),
      descricao: 'Excesso de velocidade até 20 % (BR-163, km 833)',
      valor: '130.16',
      prazoRecurso: dia('2026-12-05'),
      status: 'condutor_identificado',
      simulado: true,
    },
    {
      id: id('c6', 2),
      veiculoId: V.s10,
      condutorId: P.carlos,
      dataInfracao: quando('2026-09-02T10:10:00-04:00'),
      descricao: 'Estacionar em local proibido',
      valor: '195.23',
      prazoRecurso: null,
      status: 'paga',
      simulado: true,
    },
  ];

  const revisoesProgramadas: DadosSeed['revisoesProgramadas'] = [
    {
      id: id('c7', 1),
      veiculoId: V.hilux,
      descricao: 'Revisão 50.000 km (Localiza)',
      kmPrevisto: 50_000,
      dataPrevista: dia('2026-12-15'),
      simulado: true,
    },
    {
      id: id('c7', 2),
      veiculoId: V.strada,
      descricao: 'Revisão 40.000 km',
      kmPrevisto: 40_000,
      dataPrevista: dia('2027-02-10'),
      simulado: true,
    },
    {
      id: id('c7', 3),
      veiculoId: V.s10,
      descricao: 'Revisão 150.000 km',
      kmPrevisto: 150_000,
      dataPrevista: dia('2026-10-20'),
      simulado: true,
    },
  ];

  // João usa dois números (celular da empresa e o pessoal): qualquer um o identifica.
  const telefonesPessoa: DadosSeed['telefonesPessoa'] = [
    {
      id: id('c4', 1),
      condutorId: P.joao,
      telefone: TELEFONE_EXTRA_JOAO,
      principal: false,
      verificado: true,
      simulado: true,
    },
  ];

  return {
    condutores,
    telefonesPessoa,
    veiculos,
    contratos,
    checklists,
    abastecimentos,
    chamados,
    multas,
    revisoesProgramadas,
  };
}

export type CenarioDemo = ReturnType<typeof gerarCenarioDemo>;

export function anexarCenario(dados: DadosSeed, cenario: CenarioDemo) {
  dados.condutores.push(...cenario.condutores);
  dados.telefonesPessoa.push(...cenario.telefonesPessoa);
  dados.veiculos.push(...cenario.veiculos);
  dados.contratos.push(...cenario.contratos);
  dados.checklists.push(...cenario.checklists);
  dados.abastecimentos.push(...cenario.abastecimentos);
  dados.chamados.push(...cenario.chamados);
  dados.multas.push(...cenario.multas);
  dados.revisoesProgramadas.push(...cenario.revisoesProgramadas);
}
