// Repositórios falsos (em memória) de metas e Nota da Frota, com dados SINTÉTICOS.
import type {
  EntregaChecklist,
  FilialIndicador,
  VeiculoIndicador,
} from '../metas/metas.repositorio';
import { MetasRepositorio } from '../metas/metas.repositorio';
import type { DefinirMeta, FiltrosMetas, MetaResposta } from '../metas/metas.schema';
import type { Recorte } from '../metas/recorte';
import { NotaFrotaRepositorio } from '../nota-frota/nota-frota.repositorio';
import type { ChamadoNota, PessoaNota } from '../nota-frota/nota-frota.schema';
import {
  DEP_COMERCIAL,
  DEP_SERVICOS,
  EMPRESA_A,
  EMPRESA_B,
  FILIAL_ALFA,
  FILIAL_BETA,
} from './gastos-c3';

export const FILIAIS_TESTE: FilialIndicador[] = [
  {
    id: FILIAL_ALFA,
    nome: 'Filial Alfa',
    cidade: 'Alfa',
    empresaId: EMPRESA_A,
    empresa: 'Empresa A',
  },
  {
    id: FILIAL_BETA,
    nome: 'Filial Beta',
    cidade: 'Beta',
    empresaId: EMPRESA_B,
    empresa: 'Empresa B',
  },
];

export const VEICULOS_TESTE: VeiculoIndicador[] = [
  { id: 'v-alfa-1', filialId: FILIAL_ALFA, departamentoId: DEP_SERVICOS },
  { id: 'v-alfa-2', filialId: FILIAL_ALFA, departamentoId: DEP_COMERCIAL },
  { id: 'v-beta-1', filialId: FILIAL_BETA, departamentoId: DEP_SERVICOS },
];

const meta = (
  id: string,
  filialId: string | null,
  departamentoId: string | null,
  litros: number,
  manut: number,
  km: number,
): MetaResposta => ({
  id,
  filialId,
  filial: null,
  departamentoId,
  departamento: null,
  competenciaInicio: '2026-01-01',
  combustivelLitrosMes: litros,
  manutencaoReaisMes: manut,
  custoKmReais: km,
  checklistEmDiaPct: 90,
  padrao: filialId === null && departamentoId === null,
  atualizadoPor: 'seed',
  atualizadoEm: new Date('2026-01-01T00:00:00Z'),
  simulado: true,
});

export const METAS_TESTE: MetaResposta[] = [
  meta('m-padrao', null, null, 300, 1500, 1.2),
  meta('m-servicos', null, DEP_SERVICOS, 900, 4000, 1.1),
];

/** Toda segunda de nov/2026 com checklist no Alfa-1; o Beta-1 só na 1ª semana. */
export const ENTREGAS_TESTE: EntregaChecklist[] = [
  ...['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map((d) => ({
    veiculoId: 'v-alfa-1',
    em: new Date(`${d}T12:00:00Z`),
  })),
  ...['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map((d) => ({
    veiculoId: 'v-alfa-2',
    em: new Date(`${d}T12:00:00Z`),
  })),
  { veiculoId: 'v-beta-1', em: new Date('2026-11-02T12:00:00Z') },
];

const doRecorte = (r: Recorte, filialId: string) =>
  !r.vazio && (!r.filialIds || r.filialIds.includes(filialId));

export class MetasRepositorioFalso extends MetasRepositorio {
  metas: MetaResposta[] = METAS_TESTE.map((m) => ({ ...m }));

  listar(_f: FiltrosMetas) {
    return Promise.resolve(this.metas);
  }

  porChave(filialId: string | null, departamentoId: string | null, competencia: Date) {
    const dia = competencia.toISOString().slice(0, 10);
    return Promise.resolve(
      this.metas.find(
        (m) =>
          m.filialId === filialId &&
          m.departamentoId === departamentoId &&
          m.competenciaInicio === dia,
      ) ?? null,
    );
  }

  async salvar(d: DefinirMeta, ator: string, agora: Date) {
    const existente = await this.porChave(d.filialId, d.departamentoId, d.competenciaInicio);
    const nova: MetaResposta = {
      id: existente?.id ?? `m-${this.metas.length + 1}`,
      filialId: d.filialId,
      filial: null,
      departamentoId: d.departamentoId,
      departamento: null,
      competenciaInicio: d.competenciaInicio.toISOString().slice(0, 10),
      combustivelLitrosMes: d.combustivelLitrosMes,
      manutencaoReaisMes: d.manutencaoReaisMes,
      custoKmReais: d.custoKmReais,
      checklistEmDiaPct: d.checklistEmDiaPct,
      padrao: d.filialId === null && d.departamentoId === null,
      atualizadoPor: ator,
      atualizadoEm: agora,
      simulado: false,
    };
    this.metas = [...this.metas.filter((m) => m.id !== nova.id), nova];
    return nova;
  }

  filiais(r: Recorte) {
    return Promise.resolve(FILIAIS_TESTE.filter((f) => doRecorte(r, f.id)));
  }

  departamentos() {
    return Promise.resolve([
      { id: DEP_SERVICOS, nome: 'Serviços' },
      { id: DEP_COMERCIAL, nome: 'Comercial' },
    ]);
  }

  veiculos(r: Recorte) {
    return Promise.resolve(
      VEICULOS_TESTE.filter(
        (v) =>
          doRecorte(r, v.filialId) &&
          (!r.departamentoIds || r.departamentoIds.includes(v.departamentoId ?? '')),
      ),
    );
  }

  entregasChecklist(veiculoIds: string[], desde: Date, ate: Date) {
    return Promise.resolve(
      ENTREGAS_TESTE.filter((e) => veiculoIds.includes(e.veiculoId) && e.em >= desde && e.em < ate),
    );
  }
}

export const CHAMADOS_TESTE: ChamadoNota[] = [
  {
    id: 'c1',
    filialId: FILIAL_ALFA,
    status: 'resolvido',
    slaHoras: 24,
    responsavel: 'Oficina interna',
    abertoEm: new Date('2026-11-10T12:00:00Z'),
    resolvidoEm: new Date('2026-11-11T08:00:00Z'),
  },
  {
    id: 'c2',
    filialId: FILIAL_BETA,
    status: 'aberto',
    slaHoras: 24,
    responsavel: null,
    abertoEm: new Date('2026-11-12T12:00:00Z'),
    resolvidoEm: null,
  },
];

export const PESSOAS_TESTE: PessoaNota[] = [
  {
    id: 'p1',
    filialId: FILIAL_ALFA,
    papel: 'condutor',
    cnhValidade: new Date('2028-01-01'),
    telefones: 1,
  },
  { id: 'p2', filialId: FILIAL_ALFA, papel: 'gestor_filial', cnhValidade: null, telefones: 1 },
  // de outra filial: não entra no cadastro da Alfa
  { id: 'p3', filialId: FILIAL_BETA, papel: 'condutor', cnhValidade: null, telefones: 1 },
];

export class NotaFrotaRepositorioFalso extends NotaFrotaRepositorio {
  chamados(r: Recorte) {
    return Promise.resolve(
      CHAMADOS_TESTE.filter(
        (c) => doRecorte(r, c.filialId) && c.abertoEm >= r.inicio && c.abertoEm < r.fim,
      ),
    );
  }

  pessoas(r: Recorte) {
    return Promise.resolve(PESSOAS_TESTE.filter((p) => doRecorte(r, p.filialId)));
  }
}
