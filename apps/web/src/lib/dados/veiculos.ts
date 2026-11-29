// Camada de dados (mock) de veículos e ficha 360° (F01). Hoje lê fixtures validadas com os
// schemas zod de @frota/domain; quando o backend existir (ADR 0002), troque o corpo das
// funções por chamadas à API mantendo as assinaturas.
import {
  condutorSchema,
  contratoSchema,
  departamentoSchema,
  filialSchema,
  mascararCnh,
  veiculoSchema,
  type ContratoTipo,
  type VeiculoSituacao,
} from '@frota/domain';
import type { Origem, Tom } from '@frota/ui';
import { exibirCpf } from '../formatar';
import * as frota from './__fixtures__/frota';
import { FICHA_DEMO } from './__fixtures__/ficha';
import { cadastroPrime, transacoesPrime, type CadastroPrime, type TransacaoPrime } from './prime';

let cache: ReturnType<typeof carregar> | undefined;

/** Valida as fixtures na borda (R7), como faríamos com a resposta da API. */
function carregar() {
  const filiais = filialSchema.array().parse(frota.filiais);
  const departamentos = departamentoSchema.array().parse(frota.departamentos);
  const condutores = condutorSchema.array().parse(frota.condutores);
  const veiculos = veiculoSchema.array().parse(frota.veiculos);
  const contratos = contratoSchema.array().parse(frota.contratos);
  return {
    filiais,
    departamentos,
    condutores,
    veiculos,
    contratos,
    filialPorId: new Map(filiais.map((f) => [f.id, f])),
    deptoPorId: new Map(departamentos.map((d) => [d.id, d])),
    condutorPorId: new Map(condutores.map((c) => [c.id, c])),
    contratoPorVeiculo: new Map(contratos.map((c) => [c.veiculoId, c])),
  };
}

const base = () => (cache ??= carregar());

/**
 * Tipo de contrato na tela. A planilha do cliente (28/11) traz "Locação das Américas" como o
 * mais comum; o enum do domínio/banco ainda não tem esse valor (fica para a API/db). Até lá,
 * o mock marca metade dos próprios como `locacao_americas` só aqui, depois de validar.
 */
export type ContratoTipoWeb = ContratoTipo | 'locacao_americas';
export const CONTRATOS_WEB: ContratoTipoWeb[] = [
  'locacao_americas',
  'localiza',
  'transamerica',
  'proprio',
];

export const CONTRATO_ROTULOS: Record<ContratoTipoWeb, string> = {
  proprio: 'Próprio',
  localiza: 'Localiza',
  transamerica: 'Transamérica',
  locacao_americas: 'Locação das Américas',
};

/** Empresas do grupo (planilha "Relação de veículos" tem uma aba por empresa). */
export const EMPRESAS_GRUPO = [
  { id: 'amazonia', nome: 'Amazônia Máquinas' },
  { id: 'araguaia', nome: 'Araguaia' },
  { id: 'tratormaq', nome: 'Tratormáq' },
] as const;
export type EmpresaGrupo = (typeof EMPRESAS_GRUPO)[number]['id'];

/** Distribuição SIMULADA das filiais entre as empresas do grupo. */
const EMPRESA_POR_CIDADE: Record<string, EmpresaGrupo> = Object.fromEntries([
  ...['Sinop', 'Sorriso', 'Lucas do Rio Verde', 'Nova Mutum', 'Tapurah'].map((c) => [
    c,
    'amazonia',
  ]),
  ...[
    'Alta Floresta',
    'Matupá',
    'Porto dos Gaúchos',
    'Querência',
    'Juína',
    'Canarana',
    'Colíder',
  ].map((c) => [c, 'tratormaq']),
]);
export const empresaDaCidade = (cidade: string): EmpresaGrupo =>
  EMPRESA_POR_CIDADE[cidade] ?? 'araguaia';

export type UsoVeiculo = 'individual' | 'coletivo';
export const USO_ROTULOS: Record<UsoVeiculo, string> = {
  individual: 'Condutor fixo',
  coletivo: 'Uso coletivo · sem condutor fixo',
};

export const SITUACAO_ROTULOS: Record<VeiculoSituacao, { rotulo: string; tom: Tom }> = {
  ativo: { rotulo: 'Ativo', tom: 'sucesso' },
  manutencao: { rotulo: 'Em manutenção', tom: 'atencao' },
  bloqueado: { rotulo: 'Bloqueado no Prime', tom: 'critico' },
  inativo: { rotulo: 'Inativo', tom: 'neutro' },
  sinistrado: { rotulo: 'Sinistrado', tom: 'critico' },
};

export interface FilialResumo {
  id: string;
  cidade: string;
  empresa: EmpresaGrupo;
  veiculos: number;
}

export interface VeiculoResumo {
  id: string;
  placa: string;
  marca: string;
  modelo: string;
  /** null = o Prime não informa o ano. */
  ano: number | null;
  filialId: string;
  filial: string;
  empresa: EmpresaGrupo;
  empresaNome: string;
  /** Código (slug) do departamento; os departamentos são editáveis. */
  departamento: string;
  departamentoNome: string;
  contrato: ContratoTipoWeb;
  /** Sem condutor fixo = uso coletivo (planilha: "SEM CONDUTOR FIXO" / "USO COLETIVO"). */
  uso: UsoVeiculo;
  situacao: VeiculoSituacao;
  kmAtual: number;
  condutor: string | null;
  /** Cadastro no Prime (unidade, subunidade, vínculo, cartão, saldo). */
  prime: CadastroPrime;
  simulado: true;
}

export interface FiltroVeiculos {
  empresa?: string;
  filialId?: string;
  uso?: string;
  departamento?: string;
  situacao?: string;
  contrato?: string;
  /** Placa, modelo ou condutor. */
  busca?: string;
}

let americas: Set<string> | undefined;
/** Metade dos próprios (fora os da demo) vira Locação das Américas no mock. */
function tipoContrato(veiculoId: string, tipo: ContratoTipo): ContratoTipoWeb {
  americas ??= new Set(
    base()
      .veiculos.filter(
        (v) => base().contratoPorVeiculo.get(v.id)!.tipo === 'proprio' && v.placa !== 'QCT7H44',
      )
      .filter((_, i) => i % 2 === 0)
      .map((v) => v.id),
  );
  return americas.has(veiculoId) ? 'locacao_americas' : tipo;
}

function resumo(v: ReturnType<typeof base>['veiculos'][number]): VeiculoResumo {
  const b = base();
  const filial = b.filialPorId.get(v.filialId)!;
  // as fixtures sempre têm departamento; o schema aceita null (sem departamento fixo)
  const depto = b.deptoPorId.get(v.departamentoId ?? '')!;
  const empresa = empresaDaCidade(filial.cidade);
  return {
    id: v.id,
    placa: v.placa,
    marca: v.marca,
    modelo: v.modelo,
    ano: v.ano,
    filialId: v.filialId,
    filial: filial.cidade,
    empresa,
    empresaNome: EMPRESAS_GRUPO.find((e) => e.id === empresa)!.nome,
    departamento: depto.codigo,
    departamentoNome: depto.nome,
    contrato: tipoContrato(v.id, b.contratoPorVeiculo.get(v.id)!.tipo),
    uso: v.condutorId ? 'individual' : 'coletivo',
    situacao: v.situacao,
    kmAtual: v.kmAtual,
    condutor: v.condutorId ? (b.condutorPorId.get(v.condutorId)?.nome ?? null) : null,
    prime: cadastroPrime(
      {
        id: v.id,
        placa: v.placa,
        filial: filial.cidade,
        departamento: depto.codigo,
        contrato: b.contratoPorVeiculo.get(v.id)!.tipo,
        kmAtual: v.kmAtual,
        modelo: v.modelo,
      },
      b.veiculos.indexOf(v),
    ),
    simulado: true,
  };
}

export async function listarFiliais(): Promise<FilialResumo[]> {
  const b = base();
  return b.filiais.map((f) => ({
    id: f.id,
    cidade: f.cidade,
    empresa: empresaDaCidade(f.cidade),
    veiculos: b.veiculos.filter((v) => v.filialId === f.id).length,
  }));
}

export async function listarVeiculos(filtro: FiltroVeiculos = {}): Promise<VeiculoResumo[]> {
  const busca = filtro.busca?.trim().toUpperCase().replace(/-/g, '');
  return base()
    .veiculos.map(resumo)
    .filter(
      (v) =>
        (!filtro.empresa || v.empresa === filtro.empresa) &&
        (!filtro.filialId || v.filialId === filtro.filialId) &&
        (!filtro.uso || v.uso === filtro.uso) &&
        (!filtro.departamento || v.departamento === filtro.departamento) &&
        (!filtro.situacao || v.situacao === filtro.situacao) &&
        (!filtro.contrato || v.contrato === filtro.contrato) &&
        (!busca ||
          v.placa.includes(busca) ||
          `${v.marca} ${v.modelo}`.toUpperCase().includes(busca) ||
          (v.condutor ?? '').toUpperCase().includes(busca)),
    )
    .sort((a, b) => a.filial.localeCompare(b.filial, 'pt-BR') || a.placa.localeCompare(b.placa));
}

export interface EventoFicha {
  id: string;
  posse: string;
  quando: string;
  titulo: string;
  tipo: string;
  detalhe: string;
  origem: Origem;
  origemTexto: string;
  tom: Tom;
}

export interface PeriodoPosse {
  id: string;
  nome: string;
  intervalo: string;
}

export interface ServicoManutencao {
  data: string;
  servico: string;
  prestador: string;
  quemPagou: string;
  valor: number;
}

export interface RegraContrato {
  id: string;
  rotulo: string;
  linhas: { chave: string; valor: string }[];
  nesteVeiculo: string;
  acao: string;
}

export interface FichaVeiculo extends VeiculoResumo {
  /** Id da pessoa condutora (link para a ficha da pessoa). */
  condutorId: string | null;
  condutorDocumento: { cpf: string; cnh: string } | null;
  contratoFim: Date | null;
  franquiaPneus: number | null;
  /** Aviso de destaque no topo (ex.: liberação de emergência). */
  destaque: string | null;
  posseDesde: string | null;
  periodos: PeriodoPosse[];
  eventos: EventoFicha[];
  manutencoes: ServicoManutencao[];
  /** Últimas transações no Prime, com status e motivo de bloqueio. */
  abastecimentos: TransacaoPrime[];
  regras: RegraContrato[];
  indicadores: {
    proximaRevisao: { km: number; faltam: number; quemPaga: string };
    pneus: { restantes: number; total: number; prazo: string } | null;
    gasto12m: { valor: number; servicos: number; prestadores: number };
    usoMes: { kmPorLitro: number; custoKm: number; rodado: number; emOs: number };
  };
  sugestaoDano: {
    local: string;
    antes: string;
    depois: string;
    explicacao: string;
  } | null;
}

export interface OpcoesFicha {
  /** `can(user, 'dados_pessoais:ler')`: sem isso CPF/CNH saem mascarados (R1). */
  verDadosPessoais?: boolean;
}

export async function obterFicha360(
  idOuPlaca: string,
  { verDadosPessoais = false }: OpcoesFicha = {},
): Promise<FichaVeiculo | null> {
  const b = base();
  const chave = idOuPlaca.toUpperCase().replace(/-/g, '');
  const v = b.veiculos.find((x) => x.id === idOuPlaca || x.placa === chave);
  if (!v) return null;
  const r = resumo(v);
  const contrato = b.contratoPorVeiculo.get(v.id)!;
  const condutor = v.condutorId ? b.condutorPorId.get(v.condutorId) : undefined;
  const condutorDocumento = condutor
    ? verDadosPessoais
      ? { cpf: exibirCpf(condutor.cpf, true), cnh: condutor.cnh }
      : { cpf: exibirCpf(condutor.cpf, false), cnh: mascararCnh(condutor.cnh) }
    : null;

  const demo = v.placa === 'QBX4F21' ? FICHA_DEMO : null;
  const pneusTotal = contrato.franquiaPneus;

  return {
    ...r,
    condutorId: condutor?.id ?? null,
    condutorDocumento,
    contratoFim: contrato.fim,
    franquiaPneus: pneusTotal,
    destaque: demo?.destaque ?? null,
    posseDesde: demo?.posseDesde ?? null,
    periodos: demo?.periodos ?? [],
    eventos: demo?.eventos ?? eventosGenericos(r),
    manutencoes: demo?.manutencoes ?? [],
    abastecimentos: transacoesPrime(
      {
        id: v.id,
        placa: v.placa,
        filial: r.filial,
        departamento: r.departamento,
        contrato: r.contrato,
        kmAtual: v.kmAtual,
        modelo: v.modelo,
      },
      v.combustivel ?? null,
    ),
    regras:
      r.contrato === 'localiza' || r.contrato === 'transamerica'
        ? (demo?.regras ?? FICHA_DEMO.regras)
        : [],
    indicadores: demo?.indicadores ?? {
      proximaRevisao: {
        km: Math.ceil((v.kmAtual + 1) / 10_000) * 10_000,
        faltam: Math.ceil((v.kmAtual + 1) / 10_000) * 10_000 - v.kmAtual,
        quemPaga: r.contrato === 'proprio' ? r.empresaNome : CONTRATO_ROTULOS[r.contrato],
      },
      pneus: pneusTotal
        ? { restantes: pneusTotal, total: pneusTotal, prazo: 'fim do contrato' }
        : null,
      gasto12m: { valor: 0, servicos: 0, prestadores: 0 },
      usoMes: { kmPorLitro: 9.4, custoKm: 1.84, rodado: 0, emOs: 0 },
    },
    sugestaoDano: demo?.sugestaoDano ?? null,
  };
}

/** Cadastro bruto de um condutor (validado), com filial e veículo atual. Uso: pessoas.ts. */
export async function obterCadastroCondutor(id: string) {
  const b = base();
  const condutor = b.condutores.find((c) => c.id === id);
  if (!condutor) return null;
  const veiculo = b.veiculos.find((v) => v.condutorId === id) ?? null;
  return {
    condutor,
    filial: b.filialPorId.get(condutor.filialId)?.cidade ?? null,
    placa: veiculo?.placa ?? null,
  };
}

function eventosGenericos(v: VeiculoResumo): EventoFicha[] {
  return [
    {
      id: `${v.id}-chk`,
      posse: 'todos',
      quando: '21/11 07:50',
      titulo: 'Checklist semanal concluído',
      tipo: 'F03',
      detalhe: `5 fotos, nenhum item com problema, hodômetro ${v.kmAtual.toLocaleString('pt-BR')} km`,
      origem: 'checklist',
      origemTexto: 'hash verificado',
      tom: 'sucesso',
    },
  ];
}
