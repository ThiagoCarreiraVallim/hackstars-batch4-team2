// Registro das seções do painel. Seção nova (Checklist semanal, Nota da Frota, Metas,
// Economia de preço…) entra com UMA linha em SECOES_PAINEL; aba nova, uma linha em ABAS_PAINEL.
import type { Role } from '@frota/auth';
import type { ComponentType } from 'react';
import {
  SecaoEmpresas,
  SecaoKpisBloqueios,
  SecaoKpisResumo,
  SecaoSetor,
  SecaoUnidade,
  secaoWidget,
  type PropsSecao,
} from '@/components/painel/secoes';

export const ABAS_PAINEL: readonly { id: string; rotulo: string; href?: string }[] = [
  { id: 'resumo', rotulo: 'Resumo' },
  { id: 'gasto', rotulo: 'Gasto' },
  { id: 'bloqueios', rotulo: 'Bloqueios' },
  // Economia de preço (#69) tem página própria
  { id: 'economia', rotulo: 'Economia de preço', href: '/painel/economia' },
];
export type AbaPainel = 'resumo' | 'gasto' | 'bloqueios' | 'economia';

export interface SecaoPainel {
  id: string;
  rotulo: string;
  aba: AbaPainel;
  /** Só estes papéis veem a seção (ausente = todos com painel:ler). */
  papeis?: readonly Role[];
  /** Aparece no qnav (links-âncora do topo). Padrão: true. */
  qnav?: boolean;
  /** Ocupa a linha inteira da grade. */
  largo?: boolean;
  Componente: ComponentType<PropsSecao>;
}

const REDE: readonly Role[] = ['gestao_frota', 'diretoria'];

export const SECOES_PAINEL: SecaoPainel[] = [
  {
    id: 'resumo',
    rotulo: 'Resumo',
    aba: 'resumo',
    qnav: false,
    largo: true,
    Componente: SecaoKpisResumo,
  },
  {
    id: 'empresas',
    rotulo: 'Por empresa',
    aba: 'resumo',
    papeis: REDE,
    qnav: false,
    largo: true,
    Componente: SecaoEmpresas,
  },
  {
    id: 'unidade',
    rotulo: 'Gasto por unidade',
    aba: 'resumo',
    qnav: false,
    Componente: SecaoUnidade,
  },
  { id: 'setor', rotulo: 'Gasto por setor', aba: 'resumo', qnav: false, Componente: SecaoSetor },
  {
    id: 'total',
    rotulo: 'Gasto total',
    aba: 'gasto',
    largo: true,
    Componente: secaoWidget('total'),
  },
  {
    id: 'combustivel',
    rotulo: 'Combustível',
    aba: 'gasto',
    Componente: secaoWidget('combustivel'),
  },
  { id: 'manutencao', rotulo: 'Manutenção', aba: 'gasto', Componente: secaoWidget('manutencao') },
  { id: 'locacao', rotulo: 'Locação', aba: 'gasto', Componente: secaoWidget('locacao') },
  {
    id: 'bloqueios-resumo',
    rotulo: 'Bloqueios',
    aba: 'bloqueios',
    qnav: false,
    largo: true,
    Componente: SecaoKpisBloqueios,
  },
  {
    id: 'bloqueios',
    rotulo: 'Bloqueios',
    aba: 'bloqueios',
    largo: true,
    Componente: secaoWidget('bloqueios'),
  },
];

/** Ordem do protótipo: gestor de filial (`homeG`) e rede (`homeN`). Ids fora da lista: no fim. */
const ORDEM_FILIAL = ['combustivel', 'manutencao', 'locacao', 'total', 'bloqueios'];
const ORDEM_REDE = ['total', 'combustivel', 'manutencao', 'locacao', 'bloqueios'];

export function ehAba(v: string | undefined): v is AbaPainel {
  return ABAS_PAINEL.some((a) => a.id === v);
}

/** Seções que o perfil vê, na ordem do perfil. */
export function secoesVisiveis(
  papeis: readonly Role[],
  travado: boolean,
  secoes: SecaoPainel[] = SECOES_PAINEL,
): SecaoPainel[] {
  const ordem = travado ? ORDEM_FILIAL : ORDEM_REDE;
  const visiveis = secoes.filter((s) => !s.papeis || s.papeis.some((p) => papeis.includes(p)));
  // Só reordena entre as seções da lista; as outras ficam na posição do registro.
  const vagas = visiveis.flatMap((s, i) => (ordem.includes(s.id) ? [i] : []));
  const ordenadas = vagas
    .map((i) => visiveis[i]!)
    .sort((a, b) => ordem.indexOf(a.id) - ordem.indexOf(b.id));
  const saida = [...visiveis];
  vagas.forEach((vaga, k) => {
    saida[vaga] = ordenadas[k]!;
  });
  return saida;
}
