// Repositório em memória da ficha do veículo (F01), com dados SIMULADOS (placas e nomes
// sintéticos). Mesma semântica do Drizzle: listas vazias, null = não achou.
import { scopesForRoles } from '@frota/auth';
import type { Escopo } from '../auth/escopo';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import {
  FichaVeiculoRepositorio,
  type AbastecimentoFicha,
  type CondutorFichaLinha,
  type DocumentoCrlv,
  type EventoBruto,
  type LeituraVeiculo,
  type NovoCrlv,
  type VeiculoBase,
  type VinculoLinha,
} from '../veiculos/ficha.repositorio';
import type {
  FiltrosGestao,
  IntervaloRevisao,
  IntervaloRevisaoEntrada,
} from '../veiculos/ficha.schema';
import { DEPTO_SERVICOS, FILIAL_SINOP, FILIAL_SORRISO, POLO, UNO } from './veiculos';

export const PESSOA_A = 'c0000000-0000-4000-8000-0000000000a1';
export const PESSOA_B = 'c0000000-0000-4000-8000-0000000000b2';
export const PESSOA_INATIVA = 'c0000000-0000-4000-8000-0000000000c3';
export const AGORA_FICHA = new Date('2026-11-28T15:00:00Z');
const dias = (n: number) => new Date(AGORA_FICHA.getTime() - n * 24 * 60 * 60 * 1000);

export const BASE_POLO: VeiculoBase = {
  id: POLO.id,
  placa: POLO.placa,
  marca: POLO.marca,
  modelo: POLO.modelo,
  ano: 2024,
  situacao: 'ativo',
  combustivel: 'flex',
  capacidadeTanqueL: 52,
  kmAtual: 18_240,
  empresaId: null,
  filialId: FILIAL_SINOP,
  filialNome: 'Sinop',
  departamentoId: DEPTO_SERVICOS,
  departamentoNome: 'Serviços',
  vinculo: 'locado',
  contrato: 'localiza',
  cartaoStatus: 'liberado',
  cartaoMotivo: null,
  primeAtualizadoEm: new Date('2026-11-28T12:00:00Z'),
};

export const BASE_UNO: VeiculoBase = {
  ...BASE_POLO,
  id: UNO.id,
  placa: UNO.placa,
  marca: UNO.marca,
  modelo: UNO.modelo,
  ano: null,
  filialId: FILIAL_SORRISO,
  filialNome: 'Sorriso',
  departamentoId: null,
  departamentoNome: null,
  vinculo: null,
  contrato: 'proprio',
  kmAtual: 9_990,
};

export class FichaVeiculoRepositorioFalso extends FichaVeiculoRepositorio {
  veiculos: VeiculoBase[] = [structuredClone(BASE_POLO), structuredClone(BASE_UNO)];
  pessoasCadastro = [
    { id: PESSOA_A, nome: 'Pessoa Simulada A', ativo: true },
    { id: PESSOA_B, nome: 'Pessoa Simulada B', ativo: true },
    { id: PESSOA_INATIVA, nome: 'Pessoa Simulada Inativa', ativo: false },
  ];
  vinculosLinhas: VinculoLinha[] = [
    { veiculoId: POLO.id, pessoaId: PESSOA_A, nome: 'Pessoa Simulada A', principal: true },
  ];
  leiturasLinhas: LeituraVeiculo[] = [
    { veiculoId: POLO.id, em: dias(30), km: 17_040 },
    { veiculoId: POLO.id, em: dias(10), km: 17_840 },
  ];
  programados: { veiculoId: string; kmPrevisto: number }[] = [];
  intervalosLinhas: IntervaloRevisao[] = [];
  crlvLinhas: DocumentoCrlv[] = [];
  abastecimentosLinhas: AbastecimentoFicha[] = [
    { ocorridoEm: dias(40), litros: 40, valor: 240, km: 16_640, status: 'aprovado' },
    { ocorridoEm: dias(20), litros: 40, valor: 240, km: 17_040, status: 'aprovado' },
    {
      ocorridoEm: new Date('2026-11-10T12:00:00Z'),
      litros: 40,
      valor: 250,
      km: 17_840,
      status: 'aprovado',
    },
    {
      ocorridoEm: new Date('2026-11-20T12:00:00Z'),
      litros: 60,
      valor: 380,
      km: 18_000,
      status: 'recusado',
    },
  ];
  eventosLinhas: EventoBruto[] = [
    { tipo: 'chamado', em: dias(2), id: 'abcdef12-0000-4000-8000-000000000001', categoria: 'Pneu' },
    {
      tipo: 'abastecimento',
      em: dias(1),
      litros: 42.1,
      posto: 'Posto Simulado',
      valor: 250,
      status: 'recusado',
      motivoRecusa: 'Acima da capacidade do tanque',
    },
    {
      tipo: 'auditoria',
      em: dias(3),
      acao: 'veiculo.condutores_alterados',
      ator: 'Gestor Simulado',
    },
  ];

  async listarBase(f: FiltrosGestao, e: Escopo) {
    return this.veiculos.filter(
      (v) =>
        (!f.filialId || v.filialId === f.filialId) &&
        (!f.departamentoId || v.departamentoId === f.departamentoId) &&
        (!f.situacao || v.situacao === f.situacao) &&
        (!e.filialIds || e.filialIds.includes(v.filialId)) &&
        (!f.busca ||
          `${v.placa} ${v.marca} ${v.modelo}`.toLowerCase().includes(f.busca.toLowerCase())),
    );
  }
  async base(id: string) {
    return this.veiculos.find((v) => v.id === id) ?? null;
  }
  async vinculos(ids: string[]) {
    return this.vinculosLinhas.filter((v) => ids.includes(v.veiculoId));
  }
  async leituras(ids: string[], desde: Date) {
    return this.leiturasLinhas.filter((l) => ids.includes(l.veiculoId) && l.em >= desde);
  }
  async kmProgramados(ids: string[]) {
    return this.programados.filter((p) => ids.includes(p.veiculoId));
  }
  async intervalos() {
    return this.intervalosLinhas;
  }
  async crlvs(ids: string[]) {
    return this.crlvLinhas.filter((c) => ids.includes(c.veiculoId));
  }
  async abastecimentos(_id: string, desde: Date) {
    return this.abastecimentosLinhas.filter((a) => a.ocorridoEm >= desde);
  }
  async condutoresFicha(veiculoId: string): Promise<CondutorFichaLinha[]> {
    return this.vinculosLinhas
      .filter((v) => v.veiculoId === veiculoId)
      .map((v) => ({
        pessoaId: v.pessoaId,
        nome: v.nome,
        principal: v.principal,
        cargo: 'Técnico',
        departamento: 'SIN01 - SERVICOS',
        cnhValidade: new Date('2026-12-10T00:00:00Z'),
        telefones: ['+5565999990001'],
        checklists90d: 3,
        abastecimentos90d: 5,
      }));
  }
  async pessoas(ids: string[]) {
    return this.pessoasCadastro.filter((p) => ids.includes(p.id));
  }
  async substituirCondutores(veiculoId: string, ids: string[], principalId: string | null) {
    const antes = this.vinculosLinhas
      .filter((v) => v.veiculoId === veiculoId)
      .map((v) => v.pessoaId);
    this.vinculosLinhas = [
      ...this.vinculosLinhas.filter((v) => v.veiculoId !== veiculoId),
      ...ids.map((pessoaId) => ({
        veiculoId,
        pessoaId,
        nome: this.pessoasCadastro.find((p) => p.id === pessoaId)!.nome,
        principal: pessoaId === principalId,
      })),
    ];
    const v = this.veiculos.find((x) => x.id === veiculoId);
    if (v) Object.assign(v, { condutorId: principalId });
    return antes;
  }
  async eventos() {
    return this.eventosLinhas;
  }
  async salvarCrlv(c: NovoCrlv) {
    const doc: DocumentoCrlv = {
      id: c.id,
      veiculoId: c.veiculoId,
      vencimento: c.vencimento,
      exercicio: c.exercicio,
      url: c.url,
      sha256: c.sha256,
      mimetype: c.mimetype,
      enviadoEm: c.enviadoEm,
      liberadoCondutor: c.liberadoCondutor,
      liberadoEm: c.liberadoCondutor ? (this.crlvLinhas[0]?.liberadoEm ?? null) : null,
    };
    this.crlvLinhas = [...this.crlvLinhas.filter((x) => x.veiculoId !== c.veiculoId), doc];
    return doc;
  }
  async liberarCrlv(id: string, liberado: boolean, _ator: string, agora: Date) {
    const doc = this.crlvLinhas.find((c) => c.id === id)!;
    Object.assign(doc, { liberadoCondutor: liberado, liberadoEm: liberado ? agora : null });
    return doc;
  }
  async salvarIntervalo(e: IntervaloRevisaoEntrada, ator: string, agora: Date) {
    const existente = this.intervalosLinhas.find(
      (i) => i.marca === e.marca && i.modelo === e.modelo,
    );
    const linha: IntervaloRevisao = {
      id: existente?.id ?? 'e1000000-0000-4000-8000-000000000001',
      ...e,
      atualizadoPor: ator,
      atualizadoEm: agora,
    };
    this.intervalosLinhas = [...this.intervalosLinhas.filter((i) => i.id !== linha.id), linha];
    return linha;
  }
}

/** Pessoa logada com os escopos do papel (sem banco nem Logto). */
export function pessoa(papel: string, extra: Partial<Autenticado> = {}): Autenticado {
  return {
    ...SERVICO,
    tipo: 'pessoa',
    logtoId: `sub-${papel}`,
    papel: papel as Autenticado['papel'],
    papeis: [papel],
    escopos: scopesForRoles([papel]),
    ...extra,
  };
}
