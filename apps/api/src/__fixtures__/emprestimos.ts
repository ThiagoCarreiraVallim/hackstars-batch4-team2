// Dublês do empréstimo (F01, #45): repositório em memória, checklist e avisos falsos. Dados
// sintéticos (nomes e placas fictícios).
import type { EmprestimoSituacao } from '@frota/domain';
import { vi } from 'vitest';
import type { Notificacao } from '../lib/agente.client';
import { AvisosEmprestimo } from '../emprestimos/avisos.port';
import {
  ChecklistsDoEmprestimo,
  bloqueadoPeloCadastro,
  type ChecklistParaGravar,
  type ModeloEmprestimo,
} from '../emprestimos/checklists.port';
import {
  EmprestimosRepositorio,
  type EmprestimoLinha,
  type EntradaHistorico,
  type FiltroEmprestimos,
  type GestorDeSetor,
  type MudancaEmprestimo,
  type NovoEmprestimo,
  type PessoaEquipe,
  type VeiculoEmprestimo,
} from '../emprestimos/emprestimos.repositorio';

const uuid = (prefixo: string, n: number) =>
  `${prefixo.padEnd(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const IDS = {
  filiais: { sinop: uuid('f1', 1), sorriso: uuid('f1', 2) },
  deptos: { comercial: uuid('d1', 1), servicos: uuid('d1', 2), pecas: uuid('d1', 3) },
  veiculos: {
    strada: uuid('a1', 1),
    toro: uuid('a1', 2),
    saveiro: uuid('a1', 3),
    polo: uuid('a1', 4),
  },
  pessoas: {
    marta: uuid('b1', 1), // gestora do Serviços (Sinop)
    paulo: uuid('b1', 2), // gestor do Comercial (Sinop)
    ana: uuid('b1', 3), // gestora de frota
    joao: uuid('b1', 4), // condutor do Comercial
    carlos: uuid('b1', 5), // condutor do Serviços
    rita: uuid('b1', 6), // condutora do Serviços, sem celular
    bia: uuid('b1', 7), // condutora do Peças
  },
  usuarios: { marta: uuid('e1', 1) },
} as const;

const NOMES_FILIAL: Record<string, string> = {
  [IDS.filiais.sinop]: 'Sinop',
  [IDS.filiais.sorriso]: 'Sorriso',
};
const NOMES_DEPTO: Record<string, string> = {
  [IDS.deptos.comercial]: 'Comercial',
  [IDS.deptos.servicos]: 'Serviços',
  [IDS.deptos.pecas]: 'Peças',
};

type Registro = Omit<
  EmprestimoLinha,
  | 'placa'
  | 'modelo'
  | 'kmAtualVeiculo'
  | 'filialNome'
  | 'departamentoOrigemNome'
  | 'filialDestinoNome'
  | 'departamentoDestinoNome'
  | 'solicitanteNome'
  | 'solicitantePessoaId'
  | 'condutorNome'
  | 'saidaExecutorNome'
  | 'saidaDesignadoPorNome'
  | 'devolucaoExecutorNome'
>;

const ATIVAS: EmprestimoSituacao[] = [
  'solicitado',
  'saida_pendente',
  'emprestado',
  'devolucao_pendente',
];

export class EmprestimosRepositorioFalso extends EmprestimosRepositorio {
  readonly registros: Registro[] = [];
  readonly historicos: (EntradaHistorico & { emprestimoId: string })[] = [];
  readonly posses: {
    id: string;
    veiculoId: string;
    condutorId: string;
    inicio: Date;
    fim: Date | null;
    kmInicio: number;
    kmFim: number | null;
  }[] = [];
  readonly veiculosMem: VeiculoEmprestimo[] = [
    this.v(
      IDS.veiculos.strada,
      'TST1A11',
      'Strada',
      IDS.filiais.sinop,
      IDS.deptos.comercial,
      12_345,
    ),
    this.v(IDS.veiculos.toro, 'TST2B22', 'Toro', IDS.filiais.sinop, IDS.deptos.comercial, 40_000),
    this.v(
      IDS.veiculos.saveiro,
      'TST3C33',
      'Saveiro',
      IDS.filiais.sinop,
      IDS.deptos.comercial,
      9_000,
      'bloqueado',
    ),
    this.v(IDS.veiculos.polo, 'TST4D44', 'Polo', IDS.filiais.sinop, IDS.deptos.servicos, 5_000),
  ];
  readonly pessoas: PessoaEquipe[] = [
    this.p(IDS.pessoas.marta, 'Marta Silva', IDS.deptos.servicos),
    this.p(IDS.pessoas.paulo, 'Paulo Souza', IDS.deptos.comercial),
    this.p(IDS.pessoas.ana, 'Ana Rocha', null),
    this.p(IDS.pessoas.joao, 'João Lima', IDS.deptos.comercial),
    this.p(IDS.pessoas.carlos, 'Carlos Dias', IDS.deptos.servicos),
    this.p(IDS.pessoas.rita, 'Rita Melo', IDS.deptos.servicos),
    this.p(IDS.pessoas.bia, 'Bia Costa', IDS.deptos.pecas),
  ];
  gestores: GestorDeSetor[] = [
    {
      pessoaId: IDS.pessoas.marta,
      nome: 'Marta Silva',
      filialId: IDS.filiais.sinop,
      departamentoIds: [IDS.deptos.servicos],
    },
    {
      pessoaId: IDS.pessoas.paulo,
      nome: 'Paulo Souza',
      filialId: IDS.filiais.sinop,
      departamentoIds: [IDS.deptos.comercial],
    },
  ];
  frota = [{ pessoaId: IDS.pessoas.ana, nome: 'Ana Rocha' }];
  /** Sem a Rita (pessoa sem celular). */
  readonly fones = new Map<string, string>(
    Object.entries(IDS.pessoas)
      .filter(([k]) => k !== 'rita')
      .map(([, id], i) => [id, `+5566999990${String(100 + i)}`]),
  );
  /** usuarios.id → { nome, pessoaId } (quem pede). */
  readonly usuariosMem = new Map<
    string,
    { nome: string; pessoaId: string | null; logtoId: string }
  >([
    [
      IDS.usuarios.marta,
      { nome: 'Marta Silva', pessoaId: IDS.pessoas.marta, logtoId: 'sub-marta' },
    ],
  ]);
  /** Resumos dos checklists gravados (id → fotos). */
  readonly checklistsMem = new Map<string, { fotos: number; observacoes: string | null }>();
  private numero = 0;

  private v(
    id: string,
    placa: string,
    modelo: string,
    filialId: string,
    departamentoId: string,
    kmAtual: number,
    cartaoStatus: 'liberado' | 'bloqueado' = 'liberado',
  ): VeiculoEmprestimo {
    return {
      id,
      placa,
      modelo,
      kmAtual,
      filialId,
      filialNome: NOMES_FILIAL[filialId]!,
      departamentoId,
      departamentoNome: NOMES_DEPTO[departamentoId]!,
      situacao: 'ativo',
      cartaoStatus,
    };
  }

  private p(id: string, nome: string, departamentoId: string | null): PessoaEquipe {
    return { id, nome, ativo: true, filialId: IDS.filiais.sinop, departamentoId };
  }

  private linha(r: Registro): EmprestimoLinha {
    const v = this.veiculosMem.find((x) => x.id === r.veiculoId)!;
    const nome = (id: string | null) =>
      id ? (this.pessoas.find((p) => p.id === id)?.nome ?? null) : null;
    const usuario = r.solicitadoPor ? this.usuariosMem.get(r.solicitadoPor) : undefined;
    const designou = [...this.usuariosMem.values()].find((u) => u.logtoId === r.saidaDesignadoPor);
    return {
      ...r,
      saidaProblemas: [...r.saidaProblemas],
      devolucaoProblemas: [...r.devolucaoProblemas],
      problemasNovos: [...r.problemasNovos],
      placa: v.placa,
      modelo: v.modelo,
      kmAtualVeiculo: v.kmAtual,
      filialNome: NOMES_FILIAL[r.filialId]!,
      departamentoOrigemNome: NOMES_DEPTO[r.departamentoOrigemId]!,
      filialDestinoNome: NOMES_FILIAL[r.filialDestinoId]!,
      departamentoDestinoNome: NOMES_DEPTO[r.departamentoDestinoId]!,
      solicitanteNome: usuario?.nome ?? null,
      solicitantePessoaId: usuario?.pessoaId ?? null,
      condutorNome: nome(r.condutorId)!,
      saidaExecutorNome: nome(r.saidaExecutorId),
      saidaDesignadoPorNome: designou?.nome ?? null,
      devolucaoExecutorNome: nome(r.devolucaoExecutorId),
    };
  }

  async listar(f: FiltroEmprestimos) {
    return this.registros
      .filter(
        (r) =>
          (!f.situacao || r.situacao === f.situacao) &&
          (!f.veiculoId || r.veiculoId === f.veiculoId) &&
          (!f.departamentoId ||
            r.departamentoOrigemId === f.departamentoId ||
            r.departamentoDestinoId === f.departamentoId) &&
          (!f.executorId ||
            (r.situacao === 'saida_pendente' && r.saidaExecutorId === f.executorId) ||
            (r.situacao === 'devolucao_pendente' && r.devolucaoExecutorId === f.executorId)) &&
          (!f.emprestadosPara ||
            (['emprestado', 'devolucao_pendente'].includes(r.situacao) &&
              f.emprestadosPara.includes(r.departamentoDestinoId))),
      )
      .sort((a, b) => b.numero - a.numero)
      .map((r) => this.linha(r));
  }

  async porId(id: string) {
    const r = this.registros.find((x) => x.id === id);
    return r ? this.linha(r) : null;
  }

  async historico(id: string) {
    return this.historicos
      .filter((h) => h.emprestimoId === id)
      .map(({ ocorridoEm, texto }) => ({ ocorridoEm, texto }));
  }

  async inserir(d: NovoEmprestimo, h: EntradaHistorico) {
    if (this.registros.some((r) => r.veiculoId === d.veiculoId && ATIVAS.includes(r.situacao)))
      throw new Error('emprestimos_veiculo_ativo_uq');
    const id = uuid('c9', ++this.numero);
    this.registros.push({
      ...d,
      id,
      numero: this.numero,
      criadoEm: h.ocorridoEm,
      situacao: h.situacao,
      autorizadoPor: null,
      autorizadoEm: null,
      motivoRecusa: null,
      saidaExecutorId: null,
      saidaDesignadoPor: null,
      saidaChecklistId: null,
      saidaKm: null,
      saidaNivelCombustivel: null,
      saidaProblemas: [],
      saidaEm: null,
      devolucaoPrevistaEm: null,
      devolucaoExecutorId: null,
      devolucaoDesignadoPor: null,
      devolucaoChecklistId: null,
      devolucaoKm: null,
      devolucaoNivelCombustivel: null,
      devolucaoProblemas: [],
      devolvidoEm: null,
      kmRodados: null,
      problemasNovos: [],
      posseId: null,
    });
    this.historicos.push({ ...h, emprestimoId: id });
    return id;
  }

  async atualizar(id: string, de: EmprestimoSituacao, m: MudancaEmprestimo, h: EntradaHistorico) {
    const r = this.registros.find((x) => x.id === id);
    if (!r || r.situacao !== de) return false;
    Object.assign(r, m);
    this.historicos.push({ ...h, emprestimoId: id });
    return true;
  }

  async veiculo(id: string) {
    return this.veiculosMem.find((v) => v.id === id) ?? null;
  }

  async veiculos(filialId?: string) {
    return this.veiculosMem.filter((v) => !filialId || v.filialId === filialId);
  }

  async comEmprestimoAtivo(ids: string[]) {
    return new Set(
      this.registros
        .filter((r) => ids.includes(r.veiculoId) && ATIVAS.includes(r.situacao))
        .map((r) => r.veiculoId),
    );
  }

  async pessoa(id: string) {
    return this.pessoas.find((p) => p.id === id) ?? null;
  }

  async departamento(id: string) {
    return NOMES_DEPTO[id] ? { id, nome: NOMES_DEPTO[id], ativo: true } : null;
  }

  async equipe(departamentoId: string, filialId?: string) {
    return this.pessoas
      .filter(
        (p) =>
          p.ativo && p.departamentoId === departamentoId && (!filialId || p.filialId === filialId),
      )
      .map(({ id, nome }) => ({ id, nome }));
  }

  async gestoresDasFiliais(filialIds: string[]) {
    return this.gestores.filter((g) => filialIds.includes(g.filialId));
  }

  async gestoresFrota() {
    return this.frota;
  }

  async telefones(ids: string[]) {
    return new Map([...this.fones].filter(([id]) => ids.includes(id)));
  }

  async abrirPosse(d: { veiculoId: string; condutorId: string; inicio: Date; kmInicio: number }) {
    for (const p of this.posses) if (p.veiculoId === d.veiculoId && !p.fim) p.fim = d.inicio;
    const id = uuid('d9', this.posses.length + 1);
    this.posses.push({ ...d, id, fim: null, kmFim: null });
    return id;
  }

  async fecharPosse(posseId: string, fim: Date, kmFim: number) {
    const p = this.posses.find((x) => x.id === posseId);
    if (p && !p.fim) Object.assign(p, { fim, kmFim });
  }

  async resumoChecklists(ids: string[]) {
    return new Map([...this.checklistsMem].filter(([id]) => ids.includes(id)));
  }
}

export const MODELO_FALSO: ModeloEmprestimo = {
  id: uuid('m1', 1),
  fotos: [
    { posicao: 'frente', rotulo: 'Frente', instrucao: 'De frente', obrigatoria: true },
    { posicao: 'traseira', rotulo: 'Traseira', instrucao: 'De trás', obrigatoria: true },
    { posicao: 'pneus', rotulo: 'Pneus', instrucao: 'Opcional', obrigatoria: false },
  ],
  perguntas: [
    { codigo: 'dano_lataria', rotulo: 'Algum dano novo na lataria?', problemaQuando: 'sim' },
    { codigo: 'pneus_ok', rotulo: 'Pneus em bom estado?', problemaQuando: 'nao' },
  ],
};

export class ChecklistsDoEmprestimoFalso extends ChecklistsDoEmprestimo {
  modeloAtual: ModeloEmprestimo | null = MODELO_FALSO;
  readonly gravados: ChecklistParaGravar[] = [];
  constructor(private readonly repo?: EmprestimosRepositorioFalso) {
    super();
  }
  async modelo() {
    return this.modeloAtual;
  }
  async registrar(d: ChecklistParaGravar) {
    this.gravados.push(d);
    const id = uuid('c8', this.gravados.length);
    this.repo?.checklistsMem.set(id, { fotos: d.fotos.length, observacoes: d.observacoes });
    const v = this.repo?.veiculosMem.find((x) => x.id === d.veiculoId);
    if (v && d.km > v.kmAtual) v.kmAtual = d.km;
    return id;
  }
  async bloqueados(veiculos: Parameters<ChecklistsDoEmprestimo['bloqueados']>[0]) {
    return new Set(veiculos.filter(bloqueadoPeloCadastro).map((v) => v.id));
  }
}

export class AvisosEmprestimoFalso extends AvisosEmprestimo {
  readonly enviados: Notificacao[] = [];
  falhar = false;
  enviar = vi.fn(async (itens: Notificacao[]) => {
    if (this.falhar) throw new Error('agente fora');
    this.enviados.push(...itens);
  });
}

/** Foto base64 sintética (1 byte) com o SHA-256 certo. */
export const FOTO = {
  base64: 'AA==',
  mimetype: 'image/jpeg' as const,
  sha256: '6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d',
};
