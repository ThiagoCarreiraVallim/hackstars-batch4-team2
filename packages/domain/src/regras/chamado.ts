// Chamados (F08, contrato C5): etapas do kanban, transições, prazo por categoria, atraso e
// protocolo OS-AAAAMMDD-NNNN no dia de Cuiabá.
import type { CHAMADO_STATUS, PRIORIDADES } from '../schemas';
import { diaCodigoOs, gerarCodigoOs, proximoSequencialOs } from './codigo-os';

type ChamadoStatus = (typeof CHAMADO_STATUS)[number];
type Prioridade = (typeof PRIORIDADES)[number];

/** Etapas do C5 (a do banco continua em `chamado_status`). */
export const ETAPAS_CHAMADO = ['novo', 'em_tratamento', 'resolvido', 'cancelado'] as const;
export type EtapaChamado = (typeof ETAPAS_CHAMADO)[number];
/** Colunas do kanban e valores aceitos no `PATCH /chamados/:id`. */
export const ETAPAS_KANBAN = ['novo', 'em_tratamento', 'resolvido'] as const;
export type EtapaKanban = (typeof ETAPAS_KANBAN)[number];

export const RESPONSAVEIS_CHAMADO = [
  'Oficina interna',
  'Oficina da locadora',
  'Borracharia',
  'Gestor de frota',
] as const;
export type ResponsavelChamado = (typeof RESPONSAVEIS_CHAMADO)[number];

export interface CategoriaChamado {
  nome: string;
  prazoDias: number;
  prioridade: Prioridade;
  /** Abertura pelo app/web exige ao menos uma evidência. */
  evidenciaObrigatoria: boolean;
}

/** Tabela fixa do C5 (a migração insere as mesmas linhas em `categorias_chamado`). */
export const CATEGORIAS_CHAMADO_C5: readonly CategoriaChamado[] = [
  { nome: 'Freio', prazoDias: 1, prioridade: 'alta', evidenciaObrigatoria: false },
  { nome: 'Luz de alerta', prazoDias: 1, prioridade: 'alta', evidenciaObrigatoria: false },
  { nome: 'Pneu', prazoDias: 3, prioridade: 'media', evidenciaObrigatoria: true },
  { nome: 'Óleo', prazoDias: 5, prioridade: 'baixa', evidenciaObrigatoria: false },
  { nome: 'Motor', prazoDias: 2, prioridade: 'alta', evidenciaObrigatoria: false },
  { nome: 'Elétrica', prazoDias: 3, prioridade: 'media', evidenciaObrigatoria: false },
  { nome: 'Lataria', prazoDias: 7, prioridade: 'baixa', evidenciaObrigatoria: true },
  { nome: 'Outro', prazoDias: 3, prioridade: 'media', evidenciaObrigatoria: false },
  { nome: 'Vidro', prazoDias: 4, prioridade: 'baixa', evidenciaObrigatoria: true },
  { nome: 'Ar-condicionado', prazoDias: 5, prioridade: 'baixa', evidenciaObrigatoria: false },
  { nome: 'Bateria', prazoDias: 2, prioridade: 'media', evidenciaObrigatoria: false },
];

export const CATEGORIA_PADRAO = 'Outro';

export function etapaDoChamado(status: ChamadoStatus): EtapaChamado {
  switch (status) {
    case 'aberto':
      return 'novo';
    case 'em_andamento':
    case 'aguardando':
      return 'em_tratamento';
    case 'resolvido':
      return 'resolvido';
    case 'cancelado':
      return 'cancelado';
  }
}

export function statusDaEtapa(etapa: EtapaKanban): 'aberto' | 'em_andamento' | 'resolvido' {
  return etapa === 'novo' ? 'aberto' : etapa === 'em_tratamento' ? 'em_andamento' : 'resolvido';
}

/** Só `novo → em_tratamento`, `em_tratamento → resolvido` e `resolvido → em_tratamento`. */
export function podeMover(de: EtapaChamado, para: EtapaChamado): boolean {
  return (
    (de === 'novo' && para === 'em_tratamento') ||
    (de === 'em_tratamento' && para === 'resolvido') ||
    (de === 'resolvido' && para === 'em_tratamento')
  );
}

const DIA_MS = 24 * 60 * 60 * 1000;

export function prazoDoChamado(abertoEm: Date, prazoDias: number): Date {
  return new Date(abertoEm.getTime() + prazoDias * DIA_MS);
}

/** Atrasado: ainda aberto (nem resolvido nem cancelado) e `agora` passou do prazo. */
export function atrasado(p: { etapa: EtapaChamado; prazoEm: Date; agora: Date }): boolean {
  return p.etapa !== 'resolvido' && p.etapa !== 'cancelado' && p.agora > p.prazoEm;
}

/** Para o selo do cartão: atrasado, vence hoje (dia de Cuiabá do prazo) ou no prazo. */
export function situacaoPrazo(p: {
  etapa: EtapaChamado;
  prazoEm: Date;
  agora: Date;
}): 'atrasado' | 'vence_hoje' | 'no_prazo' {
  if (atrasado(p)) return 'atrasado';
  if (p.etapa === 'resolvido' || p.etapa === 'cancelado') return 'no_prazo';
  return diaCodigoOs(p.agora) === diaCodigoOs(p.prazoEm) ? 'vence_hoje' : 'no_prazo';
}

/** Minúsculo, sem acento, sem espaço sobrando. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** Nomes que o agente e os dados antigos usam (`pneus`, `funilaria`...) → categoria do C5. */
const SINONIMOS: Record<string, string> = {
  pneus: 'pneu',
  borracharia: 'pneu',
  funilaria: 'lataria',
  dano: 'lataria',
  vidros: 'vidro',
  'para-brisa': 'vidro',
  mecanica: 'motor',
  eletrica: 'eletrica',
  freios: 'freio',
  luz: 'luz de alerta',
  oleo: 'oleo',
  ar: 'ar-condicionado',
  'ar condicionado': 'ar-condicionado',
  baterias: 'bateria',
};

/** Acha a categoria pelo nome, sem acento e sem caixa. Sem par: "Outro". */
export function categoriaPorNome<T extends { nome: string }>(
  texto: string,
  categorias: readonly T[],
): T | undefined {
  const alvo = normalizarTexto(texto);
  const chave = SINONIMOS[alvo] ?? alvo;
  const porNome = (n: string) => categorias.find((c) => normalizarTexto(c.nome) === n);
  return porNome(chave) ?? porNome(normalizarTexto(CATEGORIA_PADRAO));
}

/** Protocolo do chamado: mesmo formato e sequência do dia das OS (`codigo-os.ts`). */
export function protocoloDoChamado(abertoEm: Date, ultimoCodigoDoDia: string | null): string {
  return gerarCodigoOs(abertoEm, proximoSequencialOs(ultimoCodigoDoDia));
}
