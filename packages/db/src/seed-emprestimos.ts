// F01 (#45): empréstimos SIMULADOS para a demo, como o `_fresh11` do protótipo: um pedido
// "Aguardando autorização" e um "Devolvido" com problema novo. Dois veículos fictícios do
// Comercial de Sinop (placas EMP...) emprestados ao Serviços; pessoas do cenário da demo.
// Idempotente: ids fixos e ON CONFLICT DO NOTHING. `numero` vem da identity do banco.
import type { Db } from './client';
import { emprestimos, emprestimosHistorico, veiculos } from './schema';
import { CENARIO_IDS } from './seed-cenario';
import { idFixo, type DadosSeed } from './seed';
import { CODIGO_PRIME_SEED } from './seed-prime';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const P = CENARIO_IDS.pessoas;
const DIA_MS = 24 * 3600 * 1000;

export const EMPRESTIMOS_SEED_IDS = {
  veiculos: { devolvido: idFixo('e45a', 1), solicitado: idFixo('e45a', 2) },
  emprestimos: { devolvido: idFixo('e45b', 1), solicitado: idFixo('e45b', 2) },
} as const;

/** Data de referência fixa (seed determinístico). */
export const REFERENCIA_EMPRESTIMOS = new Date('2025-11-27T12:00:00-04:00');

export function gerarSeedEmprestimos(
  base: Pick<DadosSeed, 'filiais' | 'departamentos'>,
  ref = REFERENCIA_EMPRESTIMOS,
) {
  const sinop = base.filiais.find((f) => f.cidade === 'Sinop')?.id;
  const depto = (codigo: string) => base.departamentos.find((d) => d.codigo === codigo)?.id;
  const comercial = depto('comercial');
  const servicos = depto('servicos');
  if (!sinop || !comercial || !servicos) throw new Error('Sinop, Comercial ou Serviços ausente.');
  const V = EMPRESTIMOS_SEED_IDS.veiculos;
  const E = EMPRESTIMOS_SEED_IDS.emprestimos;
  const quando = (dias: number, horas = 0) =>
    new Date(ref.getTime() + dias * DIA_MS + horas * 3600 * 1000);

  const veiculo = (
    id: string,
    placa: string,
    modelo: string,
    kmAtual: number,
    i: number,
  ): typeof veiculos.$inferInsert => ({
    id,
    placa,
    marca: 'Fiat',
    modelo,
    ano: 2024,
    filialId: sinop,
    departamentoId: comercial,
    condutorId: null,
    uso: 'coletivo',
    situacao: 'ativo',
    kmAtual,
    combustivel: 'flex',
    cartaoFinal: `45${String(i + 1).padStart(2, '0')}`,
    // faixa reservada ao seed (a carga real do Prime nunca usa >= 9.000.000)
    codigoPrime: CODIGO_PRIME_SEED.veiculos + 450_001 + i,
    origemDado: 'simulado',
    simulado: true,
  });

  const comum = {
    filialId: sinop,
    departamentoOrigemId: comercial,
    filialDestinoId: sinop,
    departamentoDestinoId: servicos,
    solicitadoPor: null,
    condutorId: P.carlos,
    simulado: true,
  } as const;

  const devolvido: typeof emprestimos.$inferInsert = {
    ...comum,
    id: E.devolvido,
    veiculoId: V.devolvido,
    dias: 3,
    motivo: 'Veículo do setor em manutenção',
    situacao: 'devolvido',
    autorizadoPor: 'seed',
    autorizadoEm: quando(-6, 1),
    saidaExecutorId: P.joao,
    saidaDesignadoPor: 'seed',
    saidaKm: 30_200,
    saidaNivelCombustivel: 'C',
    saidaProblemas: [],
    saidaEm: quando(-6, 3),
    devolucaoPrevistaEm: quando(-3, 3),
    devolucaoExecutorId: P.carlos,
    devolucaoDesignadoPor: 'seed',
    devolucaoKm: 30_598,
    devolucaoNivelCombustivel: '1/2',
    devolucaoProblemas: ['Pneus em bom estado?'],
    devolvidoEm: quando(-3, 2),
    kmRodados: 398,
    problemasNovos: ['Pneus em bom estado?'],
    criadoEm: quando(-6),
    atualizadoEm: quando(-3, 2),
  };
  const solicitado: typeof emprestimos.$inferInsert = {
    ...comum,
    id: E.solicitado,
    veiculoId: V.solicitado,
    dias: 3,
    motivo: 'Atendimento em campo',
    situacao: 'solicitado',
    criadoEm: quando(0),
    atualizadoEm: quando(0),
  };

  const h = (
    emprestimoId: string,
    n: number,
    ocorridoEm: Date,
    situacao: typeof emprestimosHistorico.$inferInsert.situacao,
    texto: string,
  ): typeof emprestimosHistorico.$inferInsert => ({
    id: idFixo('e45c', n),
    emprestimoId,
    ocorridoEm,
    atorId: 'seed',
    situacao,
    texto,
    simulado: true,
  });
  const historico = [
    h(E.devolvido, 1, quando(-6), 'solicitado', 'Pedido pelo Serviços para 3 dias.'),
    h(E.devolvido, 2, quando(-6, 1), 'saida_pendente', 'Autorizado pelo Gestor de Frota.'),
    h(E.devolvido, 3, quando(-6, 2), 'saida_pendente', 'Checklist de saída designado.'),
    h(E.devolvido, 4, quando(-6, 3), 'emprestado', 'Checklist de saída feito.'),
    h(E.devolvido, 5, quando(-3, 1), 'devolucao_pendente', 'Checklist de devolução designado.'),
    h(
      E.devolvido,
      6,
      quando(-3, 2),
      'devolvido',
      'Checklist de devolução feito · 398 km rodados · problema novo: Pneus em bom estado?',
    ),
    h(E.solicitado, 7, quando(0), 'solicitado', 'Pedido pelo Serviços para 3 dias.'),
  ];

  return {
    veiculos: [
      veiculo(V.devolvido, 'EMP0A01', 'Strada', 30_598, 0),
      veiculo(V.solicitado, 'EMP0B02', 'Toro', 15_420, 1),
    ],
    // o devolvido primeiro: ganha o EMP-0001
    emprestimos: [devolvido, solicitado],
    historico,
  };
}

export async function aplicarSeedEmprestimos(
  tx: Tx | Db,
  base: Pick<DadosSeed, 'filiais' | 'departamentos'>,
): Promise<void> {
  const dados = gerarSeedEmprestimos(base);
  await tx.insert(veiculos).values(dados.veiculos).onConflictDoNothing();
  await tx.insert(emprestimos).values(dados.emprestimos).onConflictDoNothing();
  await tx.insert(emprestimosHistorico).values(dados.historico).onConflictDoNothing();
}
