// Camada de dados (mock) de veículos e ficha 360° (F01). Hoje lê fixtures validadas com os
// schemas zod de @frota/domain; quando o backend existir (ADR 0002), troque o corpo das
// funções por chamadas à API mantendo as assinaturas.
import {
  condutorSchema,
  contratoSchema,
  departamentoSchema,
  filialSchema,
  mascararCnh,
  mascararCpf,
  veiculoSchema,
  type ContratoTipo,
  type DepartamentoCodigo,
  type VeiculoSituacao,
} from '@frota/domain';
import type { Origem, Tom } from '@frota/ui';
import * as frota from './__fixtures__/frota';
import { FICHA_DEMO } from './__fixtures__/ficha';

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

export const CONTRATO_ROTULOS: Record<ContratoTipo, string> = {
  proprio: 'Próprio',
  localiza: 'Localiza',
  transamerica: 'Transamérica',
  locacao_americas: 'Locação das Américas',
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
  veiculos: number;
}

export interface VeiculoResumo {
  id: string;
  placa: string;
  marca: string;
  modelo: string;
  ano: number;
  filialId: string;
  filial: string;
  departamento: DepartamentoCodigo;
  departamentoNome: string;
  contrato: ContratoTipo;
  situacao: VeiculoSituacao;
  kmAtual: number;
  condutor: string | null;
  simulado: true;
}

export interface FiltroVeiculos {
  filialId?: string;
  departamento?: string;
  situacao?: string;
  contrato?: string;
  /** Placa, modelo ou condutor. */
  busca?: string;
}

function resumo(v: ReturnType<typeof base>['veiculos'][number]): VeiculoResumo {
  const b = base();
  const filial = b.filialPorId.get(v.filialId)!;
  // as fixtures sempre têm departamento; o schema aceita null (sem departamento fixo)
  const depto = b.deptoPorId.get(v.departamentoId ?? '')!;
  return {
    id: v.id,
    placa: v.placa,
    marca: v.marca,
    modelo: v.modelo,
    ano: v.ano,
    filialId: v.filialId,
    filial: filial.cidade,
    departamento: depto.codigo,
    departamentoNome: depto.nome,
    contrato: b.contratoPorVeiculo.get(v.id)!.tipo,
    situacao: v.situacao,
    kmAtual: v.kmAtual,
    condutor: v.condutorId ? (b.condutorPorId.get(v.condutorId)?.nome ?? null) : null,
    simulado: true,
  };
}

export async function listarFiliais(): Promise<FilialResumo[]> {
  const b = base();
  return b.filiais.map((f) => ({
    id: f.id,
    cidade: f.cidade,
    veiculos: b.veiculos.filter((v) => v.filialId === f.id).length,
  }));
}

export async function listarVeiculos(filtro: FiltroVeiculos = {}): Promise<VeiculoResumo[]> {
  const busca = filtro.busca?.trim().toUpperCase().replace(/-/g, '');
  return base()
    .veiculos.map(resumo)
    .filter(
      (v) =>
        (!filtro.filialId || v.filialId === filtro.filialId) &&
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
  condutorDocumento: { cpf: string; cnh: string } | null;
  contratoFim: Date | null;
  franquiaPneus: number | null;
  /** Aviso de destaque no topo (ex.: liberação de emergência). */
  destaque: string | null;
  posseDesde: string | null;
  periodos: PeriodoPosse[];
  eventos: EventoFicha[];
  manutencoes: ServicoManutencao[];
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
      ? { cpf: condutor.cpf, cnh: condutor.cnh }
      : { cpf: mascararCpf(condutor.cpf), cnh: mascararCnh(condutor.cnh) }
    : null;

  const demo = v.placa === 'QBX4F21' ? FICHA_DEMO : null;
  const pneusTotal = contrato.franquiaPneus;

  return {
    ...r,
    condutorDocumento,
    contratoFim: contrato.fim,
    franquiaPneus: pneusTotal,
    destaque: demo?.destaque ?? null,
    posseDesde: demo?.posseDesde ?? null,
    periodos: demo?.periodos ?? [],
    eventos: demo?.eventos ?? eventosGenericos(r),
    manutencoes: demo?.manutencoes ?? [],
    regras: r.contrato === 'proprio' ? [] : (demo?.regras ?? FICHA_DEMO.regras),
    indicadores: demo?.indicadores ?? {
      proximaRevisao: {
        km: Math.ceil((v.kmAtual + 1) / 10_000) * 10_000,
        faltam: Math.ceil((v.kmAtual + 1) / 10_000) * 10_000 - v.kmAtual,
        quemPaga: r.contrato === 'proprio' ? 'Amazônia Máquinas' : CONTRATO_ROTULOS[r.contrato],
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

function eventosGenericos(v: VeiculoResumo): EventoFicha[] {
  return [
    {
      id: `${v.id}-chk`,
      posse: 'todos',
      quando: '21/11 07:50',
      titulo: 'Checklist semanal concluído',
      tipo: 'F03',
      detalhe: `8 fotos, 14 itens OK, hodômetro ${v.kmAtual.toLocaleString('pt-BR')} km`,
      origem: 'checklist',
      origemTexto: 'hash verificado',
      tom: 'sucesso',
    },
  ];
}
