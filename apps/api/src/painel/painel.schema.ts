// GET /painel (três visões) e GET /painel/nota-frota. Formato dos KPIs, exceções e alertas
// igual ao mock de apps/web/src/lib/dados/painel.ts, em snake_case.
import type { PRIORIDADES } from '@frota/domain';
import { z } from 'zod';
import { diaSchema, mesSchema } from '../comum/consulta';
import type { FiltroRestrito } from '../comum/escopo-sql';

export const VISOES = ['operacional', 'estrategica', 'diretoria'] as const;
export type Visao = (typeof VISOES)[number];

export const filtrosPainelSchema = z
  .object({
    visao: z.enum(VISOES).default('operacional'),
    /** Mês de referência (AAAA-MM). Sem mês nem período: mês atual em MT. */
    mes: mesSchema.optional(),
    desde: diaSchema.optional(),
    ate: diaSchema.optional(),
    empresaId: z.uuid().optional(),
    filialId: z.uuid().optional(),
    departamentoId: z.uuid().optional(),
    veiculoId: z.uuid().optional(),
  })
  .refine((v) => !v.desde || !v.ate || v.desde <= v.ate, {
    message: 'desde deve ser anterior ou igual a ate.',
    path: ['ate'],
  });
export type FiltrosPainel = z.output<typeof filtrosPainelSchema>;

const peso = z.coerce.number().min(0).max(100).default(25);
export const filtrosNotaSchema = filtrosPainelSchema.safeExtend({
  pesoChecklists: peso,
  pesoChamados: peso,
  pesoCadastros: peso,
  pesoTempo: peso,
});
export type FiltrosNota = z.output<typeof filtrosNotaSchema>;

/** Escopo resolvido: período [inicio, fim) em instantes UTC. */
export interface Escopo {
  empresaId?: string;
  filialId?: string;
  departamentoId?: string;
  veiculoId?: string;
  /** Escopo de dados da sessão (C4), já cruzado com os filtros pedidos. */
  restricao?: FiltroRestrito;
  inicio: Date;
  fim: Date;
}

export const TONS = ['sucesso', 'atencao', 'critico', 'info', 'neutro', 'ia'] as const;
export type Tom = (typeof TONS)[number];
export type OrigemUi =
  'prime' | 'mobi7' | 'sigasul' | 'manual' | 'ia' | 'checklist' | 'fatura' | 'xml';

export interface Kpi {
  rotulo: string;
  valor: string;
  variacao: string;
  tom: Tom;
}

export interface Excecao {
  id: string;
  rotulo: string;
  tom: Tom;
  funcionalidade: string;
  texto: string;
  origem: OrigemUi;
  origemTexto?: string;
  href: string;
}

export interface AlertaDados {
  id: string;
  tipo:
    | 'rastreador_mudo'
    | 'abastecimento_sem_km'
    | 'hodometro_volta'
    | 'arquivo_atrasado'
    | 'abastecimento_recusado';
  rotulo: string;
  tom: Tom;
  texto: string;
  meta: string;
}

// --- linhas que o repositório entrega ---------------------------------------------------

export interface VeiculoPainel {
  id: string;
  placa: string;
  empresaId: string | null;
  filialId: string;
  departamentoId: string | null;
  condutorId: string | null;
  uso: 'individual' | 'coletivo';
  situacao: string;
  combustivel: string | null;
  cartaoFinal: string | null;
  cartaoStatus: 'liberado' | 'bloqueado';
  cartaoMotivo: string | null;
  cartaoAtualizadoEm: Date | null;
  ultimoChecklistEm: Date | null;
}

export interface ChamadoPainel {
  id: string;
  veiculoId: string | null;
  placa: string | null;
  filialId: string | null;
  categoria: string;
  prioridade: (typeof PRIORIDADES)[number];
  status: string;
  slaHoras: number;
  abertoEm: Date;
  resolvidoEm: Date | null;
}

export interface FilialPainel {
  id: string;
  nome: string;
  cidade: string;
  empresaId: string | null;
}

export interface EmpresaPainel {
  id: string;
  nome: string;
}

export interface CondutorPainel {
  id: string;
  filialId: string;
  nome: string;
  telefone: string | null;
  cnhValidade: Date | null;
}

export interface LiberacaoPainel {
  veiculoId: string;
  placa: string;
  litrosMax: number | null;
  validaAte: Date;
}

export interface MultaPainel {
  id: string;
  veiculoId: string;
  placa: string;
  ait: string | null;
  valor: number;
  prazoIndicacao: Date | null;
  prazoRecurso: Date | null;
}

export interface OrcamentoPainel {
  filialId: string;
  area: string;
  categoria: string;
  origem: string;
  competencia: Date;
  previsto: number;
  realizado: number | null;
}
