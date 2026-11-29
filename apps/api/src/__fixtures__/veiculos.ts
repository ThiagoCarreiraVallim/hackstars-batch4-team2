import { dentroDoEscopo, type FiltroRestrito } from '../comum/escopo-sql';
import { VeiculosRepositorio } from '../veiculos/veiculos.repositorio';
import type {
  AtualizarVeiculo,
  CriarVeiculo,
  FiltrosVeiculos,
  VeiculoResposta,
} from '../veiculos/veiculos.schema';

export const FILIAL_SINOP = '7a000000-0000-4000-8000-000000000001';
export const FILIAL_SORRISO = '7a000000-0000-4000-8000-000000000002';
export const DEPTO_SERVICOS = '7a000000-0000-4000-8000-0000000000d1';

/** Polo do cenário da demo (SIMULADO). */
export const POLO: VeiculoResposta = {
  id: 'c1000000-0000-4000-8000-000000000005',
  placa: 'RQP3E45',
  marca: 'Volkswagen',
  modelo: 'Polo',
  ano: 2024,
  empresaId: null,
  filialId: FILIAL_SINOP,
  departamentoId: DEPTO_SERVICOS,
  centroCustoId: null,
  condutorId: 'c0000000-0000-4000-8000-000000000006',
  uso: 'individual',
  tipo: 'carro',
  situacao: 'ativo',
  kmAtual: 18_240,
  combustivel: 'flex',
  capacidadeTanqueL: 52,
  renavam: null,
  chassi: null,
  contrato: 'localiza',
  cartao: { final: '5093', status: 'liberado', motivo: null },
  prime: {
    codigo: 5,
    unidade: 'SIN01',
    subunidade: 'SIN01 - SERVICOS',
    vinculo: 'locado',
    tipo: 'PASSEIO',
    prefixo: null,
    saldoContratado: 800,
    saldoRestante: 120,
    atualizadoEm: new Date('2026-11-01T12:00:00Z'),
  },
  exigirDocumentacao: false,
  origemDado: 'simulado',
  simulado: true,
  criadoEm: new Date('2026-11-01T12:00:00Z'),
  atualizadoEm: new Date('2026-11-01T12:00:00Z'),
};

export const UNO: VeiculoResposta = {
  ...POLO,
  id: 'c1000000-0000-4000-8000-000000000006',
  placa: 'SBU5F67',
  marca: 'Fiat',
  modelo: 'Uno',
  filialId: FILIAL_SORRISO,
  condutorId: null,
  uso: 'coletivo',
  situacao: 'manutencao',
  capacidadeTanqueL: 48,
  contrato: 'proprio',
  cartao: { final: '6021', status: 'liberado', motivo: null },
};

/** Repositório em memória com a mesma semântica do Drizzle (filtros, 404 = null). */
export class VeiculosRepositorioFalso extends VeiculosRepositorio {
  constructor(public linhas: VeiculoResposta[] = [structuredClone(POLO), structuredClone(UNO)]) {
    super();
  }

  async listar(f: FiltrosVeiculos, restricao?: FiltroRestrito) {
    const busca = f.busca?.toLowerCase();
    return this.linhas
      .filter(
        (v) =>
          dentroDoEscopo(restricao, v) &&
          (!f.empresaId || v.empresaId === f.empresaId) &&
          (!f.filialId || v.filialId === f.filialId) &&
          (!f.centroCustoId || v.centroCustoId === f.centroCustoId) &&
          (!f.uso || v.uso === f.uso) &&
          (!f.departamentoId || v.departamentoId === f.departamentoId) &&
          (!f.condutorId || v.condutorId === f.condutorId) &&
          (!f.situacao || v.situacao === f.situacao) &&
          (!f.contrato || v.contrato === f.contrato) &&
          (!busca || `${v.placa} ${v.marca} ${v.modelo}`.toLowerCase().includes(busca)),
      )
      .sort((a, b) => a.placa.localeCompare(b.placa))
      .slice(f.offset, f.offset + f.limite)
      .map((v) => structuredClone(v));
  }

  // devolve cópias, como um banco de verdade (o service compara antes × depois)
  async porId(id: string, restricao?: FiltroRestrito) {
    const v = this.linhas.find((x) => x.id === id && dentroDoEscopo(restricao, x));
    return v ? structuredClone(v) : null;
  }

  async porPlaca(placa: string, restricao?: FiltroRestrito) {
    const v = this.linhas.find((x) => x.placa === placa && dentroDoEscopo(restricao, x));
    return v ? structuredClone(v) : null;
  }

  async criar({ contrato, ...dados }: CriarVeiculo, agora: Date) {
    const novo: VeiculoResposta = {
      ...dados,
      id: `00000000-0000-4000-8000-${String(this.linhas.length + 1).padStart(12, '0')}`,
      empresaId: dados.empresaId ?? null,
      departamentoId: dados.departamentoId ?? null,
      tipo: dados.tipo ?? null,
      centroCustoId: dados.centroCustoId ?? null,
      condutorId: dados.condutorId ?? null,
      combustivel: dados.combustivel ?? null,
      capacidadeTanqueL: dados.capacidadeTanqueL ?? null,
      renavam: dados.renavam ?? null,
      chassi: dados.chassi ?? null,
      contrato,
      cartao: dados.cartaoFinal
        ? { final: dados.cartaoFinal, status: 'liberado', motivo: null }
        : null,
      prime: null,
      origemDado: 'sistema',
      simulado: false,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    delete (novo as Partial<CriarVeiculo>).cartaoFinal;
    this.linhas.push(novo);
    return structuredClone(novo);
  }

  async atualizar(id: string, dados: AtualizarVeiculo, agora: Date) {
    const v = this.linhas.find((x) => x.id === id);
    if (!v) return null;
    const { cartaoFinal, cartaoStatus, cartaoMotivo, ...resto } = dados;
    Object.assign(v, resto, { atualizadoEm: agora });
    atualizarCartao(v, cartaoFinal, cartaoStatus, cartaoMotivo);
    return structuredClone(v);
  }
}

function atualizarCartao(
  v: VeiculoResposta,
  cartaoFinal: string | null | undefined,
  cartaoStatus: 'liberado' | 'bloqueado' | undefined,
  cartaoMotivo: string | null | undefined,
) {
  if (cartaoFinal !== undefined || cartaoStatus !== undefined || cartaoMotivo !== undefined) {
    v.cartao = {
      final: cartaoFinal ?? v.cartao?.final ?? '0000',
      status: cartaoStatus ?? v.cartao?.status ?? 'liberado',
      motivo: cartaoMotivo !== undefined ? cartaoMotivo : (v.cartao?.motivo ?? null),
    };
  }
}
