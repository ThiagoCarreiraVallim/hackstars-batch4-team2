// F04/C2: um veículo SIMULADO em cada status do checklist semanal (entregue, pendente,
// bloqueado e em aprovação), com datas relativas a `agora`: rodar o seed de novo recoloca cada
// um no seu status. Placas fictícias (prefixo CKS); condutores do cenário da demo.
// Depois das 17h de sexta e no fim de semana não existe "pendente": a entrega que cobre o prazo
// vencido cai nesta semana, então o veículo "pendente" aparece como entregue nessa janela.
import {
  APROVACAO_AUTOMATICA_MIN,
  inicioDaSemana,
  motivoBloqueioChecklist,
  ultimoPrazoVencido,
} from '@frota/domain';
import { MOTIVO_CHECKLIST_PREFIXO } from '@frota/integrations';
import { sql as sqlTag } from 'drizzle-orm';
import type { Db } from './client';
import { checklists, veiculos } from './schema';
import { CENARIO_IDS } from './seed-cenario';
import { MODELO_C1_ID } from './seed-checklist';
import type { DadosSeed } from './seed';
import { CODIGO_PRIME_SEED } from './seed-prime';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const id = (prefixo: string, n: number) =>
  `${prefixo.padEnd(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

const HORA_MS = 3600 * 1000;
const DIA_MS = 24 * HORA_MS;

export const STATUS_SEMANAL_SEED = ['entregue', 'pendente', 'bloqueado', 'em_aprovacao'] as const;

/** IDs e placas fixos (fictícios) por status. */
export const VEICULOS_SEMANAL = {
  entregue: { id: id('c5', 1), placa: 'CKS0A01', checklistId: id('c6', 1) },
  pendente: { id: id('c5', 2), placa: 'CKS0B02', checklistId: id('c6', 2) },
  bloqueado: { id: id('c5', 3), placa: 'CKS0C03', checklistId: id('c6', 3) },
  em_aprovacao: { id: id('c5', 4), placa: 'CKS0D04', checklistId: id('c6', 4) },
} as const;

/** Quem usa cada veículo (condutor fixo). */
const CONDUTOR = {
  entregue: CENARIO_IDS.pessoas.thiago,
  pendente: CENARIO_IDS.pessoas.carlos,
  bloqueado: CENARIO_IDS.pessoas.joao,
  em_aprovacao: CENARIO_IDS.pessoas.thiago,
} as const;

const MODELOS = {
  entregue: ['Fiat', 'Strada'],
  pendente: ['Volkswagen', 'Saveiro'],
  bloqueado: ['Chevrolet', 'Montana'],
  em_aprovacao: ['Fiat', 'Fiorino'],
} as const;

export function gerarChecklistSemanal(
  base: Pick<DadosSeed, 'filiais' | 'departamentos'>,
  agora: Date,
) {
  const sinop = base.filiais.find((f) => f.cidade === 'Sinop')?.id;
  if (!sinop) throw new Error('Filial Sinop ausente no seed.');
  const servicos = base.departamentos.find((d) => d.codigo === 'servicos')?.id ?? null;

  const semana = inicioDaSemana(agora).getTime();
  const vencido = ultimoPrazoVencido(agora);
  const motivo = `${MOTIVO_CHECKLIST_PREFIXO} ${motivoBloqueioChecklist(vencido)}`;
  const duasSemanasAtras = new Date(inicioDaSemana(vencido).getTime() - 7 * DIA_MS + 9 * HORA_MS);
  // entregue nesta semana, sem passar de agora
  const nestaSemana = new Date(Math.max(semana, agora.getTime() - 2 * HORA_MS));
  // pendente: entregou na semana do último prazo vencido (cobre o prazo), nada nesta semana
  const semanaDoPrazo = new Date(inicioDaSemana(vencido).getTime() + 9 * HORA_MS);

  const veiculosSeed: (typeof veiculos.$inferInsert)[] = STATUS_SEMANAL_SEED.map((s, i) => {
    const bloqueado = s === 'bloqueado' || s === 'em_aprovacao';
    return {
      id: VEICULOS_SEMANAL[s].id,
      placa: VEICULOS_SEMANAL[s].placa,
      marca: MODELOS[s][0],
      modelo: MODELOS[s][1],
      ano: 2024,
      filialId: sinop,
      departamentoId: servicos,
      condutorId: CONDUTOR[s],
      situacao: 'ativo',
      kmAtual: 20_000 + i * 5_000,
      combustivel: 'flex',
      cartaoFinal: `90${String(i + 1).padStart(2, '0')}`,
      // faixa reservada ao seed (a carga real do Prime nunca usa >= 9.000.000)
      codigoPrime: CODIGO_PRIME_SEED.veiculos + 400_001 + i,
      cartaoStatus: bloqueado ? 'bloqueado' : 'liberado',
      cartaoMotivo: bloqueado ? motivo : null,
      cartaoAtualizadoEm: bloqueado ? vencido : null,
      origemDado: 'simulado',
      simulado: true,
    };
  });

  const realizado: Record<(typeof STATUS_SEMANAL_SEED)[number], Date> = {
    entregue: nestaSemana,
    pendente: semanaDoPrazo,
    bloqueado: duasSemanasAtras,
    em_aprovacao: agora,
  };
  const checklistsSeed: (typeof checklists.$inferInsert)[] = STATUS_SEMANAL_SEED.map((s, i) => ({
    id: VEICULOS_SEMANAL[s].checklistId,
    veiculoId: VEICULOS_SEMANAL[s].id,
    condutorId: CONDUTOR[s],
    modeloId: MODELO_C1_ID,
    modeloVersao: 1,
    realizadoEm: realizado[s],
    km: 20_000 + i * 5_000,
    origem: 'pwa',
    prazoSituacao: s === 'em_aprovacao' ? 'em_aprovacao' : 'no_prazo',
    aprovacaoAte:
      s === 'em_aprovacao'
        ? new Date(agora.getTime() + APROVACAO_AUTOMATICA_MIN * 60 * 1000)
        : null,
    aprovadoEm: null,
    aprovadoPor: null,
    simulado: true,
    criadoEm: realizado[s],
  }));
  return { veiculos: veiculosSeed, checklists: checklistsSeed };
}

const excluded = (coluna: string) => sqlTag.raw(`excluded."${coluna}"`);

/** Grava (ou recoloca no status) os 4 veículos do checklist semanal. */
export async function aplicarSeedChecklistSemanal(
  tx: Tx | Db,
  base: Pick<DadosSeed, 'filiais' | 'departamentos'>,
  agora = new Date(),
): Promise<void> {
  const dados = gerarChecklistSemanal(base, agora);
  await tx
    .insert(veiculos)
    .values(dados.veiculos)
    .onConflictDoUpdate({
      target: veiculos.id,
      set: {
        cartaoStatus: excluded('cartao_status'),
        cartaoMotivo: excluded('cartao_motivo'),
        cartaoAtualizadoEm: excluded('cartao_atualizado_em'),
        codigoPrime: excluded('codigo_prime'),
      },
    });
  await tx
    .insert(checklists)
    .values(dados.checklists)
    .onConflictDoUpdate({
      target: checklists.id,
      set: {
        realizadoEm: excluded('realizado_em'),
        criadoEm: excluded('criado_em'),
        prazoSituacao: excluded('prazo_situacao'),
        aprovacaoAte: excluded('aprovacao_ate'),
        aprovadoEm: excluded('aprovado_em'),
        aprovadoPor: excluded('aprovado_por'),
      },
    });
}
