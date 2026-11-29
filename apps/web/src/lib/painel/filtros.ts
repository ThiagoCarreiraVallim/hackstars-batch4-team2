// Filtros do painel em searchParams (`de`, `ate`, `empresa`, `cidade`, `filial_id`,
// `departamento`) e o recorte que cada perfil vê. O servidor da API aplica o escopo de novo (C4).
import type { Role } from '@frota/auth';
import type { ConsultaIndicadores, OpcoesIndicadores } from '../indicadores/api';
import type { Periodo } from './periodo';

export type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FiltrosPainel {
  empresa: string[];
  cidade?: string;
  filialId?: string;
  departamento?: string;
}

/** Perfil que só vê a própria unidade e setor (gestor de filial). */
export interface EscopoPainel {
  travado: boolean;
  /** TODO(C4): virão do escopo da sessão (#57); até lá, a API aplica o stub. */
  filialId?: string;
  departamentoId?: string;
}

type ComPapeis = { papeis: readonly Role[] } | null;

/** Gestão de frota e diretoria veem a rede toda e a comparação entre empresas. */
const PAPEIS_REDE: readonly Role[] = ['gestao_frota', 'diretoria', 'admin_ti'];

export function vePorEmpresa(sessao: ComPapeis): boolean {
  return !!sessao?.papeis.some((p) => p === 'gestao_frota' || p === 'diretoria');
}

/** TODO(C4): trocar pelo escopo da sessão da issue de escopo por departamento (#57). */
export function escopoPainel(sessao: ComPapeis): EscopoPainel {
  const rede = !!sessao?.papeis.some((p) => PAPEIS_REDE.includes(p));
  const gestorFilial = !!sessao?.papeis.includes('gestor_filial');
  return { travado: gestorFilial && !rede };
}

/** Lê e valida os filtros; quem está travado não escolhe empresa, unidade nem setor. */
export function lerFiltros(busca: Busca, escopo: EscopoPainel): FiltrosPainel {
  if (escopo.travado) {
    return { empresa: [], filialId: escopo.filialId, departamento: escopo.departamentoId };
  }
  const empresa = (um(busca.empresa) ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => RE_UUID.test(s));
  const cidade = um(busca.cidade)?.trim().slice(0, 80) || undefined;
  const filialId = um(busca.filial_id);
  const departamento = um(busca.departamento);
  return {
    empresa: [...new Set(empresa)],
    cidade,
    filialId: filialId && RE_UUID.test(filialId) ? filialId : undefined,
    departamento: departamento && RE_UUID.test(departamento) ? departamento : undefined,
  };
}

export function consulta(f: FiltrosPainel, p: { de: string; ate: string }): ConsultaIndicadores {
  return {
    de: p.de,
    ate: p.ate,
    empresa: f.empresa.length ? f.empresa : undefined,
    cidade: f.cidade,
    filialId: f.filialId,
    departamento: f.departamento,
  };
}

/** Quantos filtros de recorte estão ligados (botão "⚙ Filtros (n)"). */
export function filtrosAtivos(f: FiltrosPainel, periodo: Periodo): number {
  return (
    (f.empresa.length ? 1 : 0) +
    (f.cidade ? 1 : 0) +
    (f.filialId ? 1 : 0) +
    (f.departamento ? 1 : 0) +
    (periodo.atalho === '12m' ? 0 : 1)
  );
}

export type DimensaoLocal = 'empresa' | 'cidade' | 'filial';

/**
 * Dimensão de "Por <local>" (como `locDim`): unidade travada ou escolhida → filial; sem
 * empresa → empresa; senão filial. O v14 trocou o filtro de cidade pelo de unidade, então a
 * cidade só aparece quando vem na URL (drill).
 */
export function dimensaoLocal(escopo: EscopoPainel, f: FiltrosPainel): DimensaoLocal {
  if (escopo.travado || f.filialId) return 'filial';
  if (!f.empresa.length && !f.cidade) return 'empresa';
  return 'filial';
}

export const ROTULO_LOCAL: Record<DimensaoLocal, string> = {
  empresa: 'empresa',
  cidade: 'cidade',
  filial: 'unidade',
};

/** Rótulo da unidade: código do Prime (AMAZ01…) ou o nome. */
export function rotuloFilial(f: { nome: string; unidadePrime: string | null }): string {
  return f.unidadePrime?.split(' - ')[0]?.trim() || f.nome;
}

/** "Grupo", as empresas escolhidas ou a unidade, mais setor e período. */
export function resumoFiltros(
  f: FiltrosPainel,
  periodo: Periodo,
  opcoes: OpcoesIndicadores | null,
  escopo: EscopoPainel,
): string {
  const partes: string[] = [];
  if (escopo.travado) partes.push('Sua unidade');
  else if (f.filialId) {
    const filial = opcoes?.filiais.find((x) => x.id === f.filialId);
    partes.push(filial ? rotuloFilial(filial) : 'Unidade escolhida');
  } else if (f.empresa.length) {
    partes.push(
      f.empresa
        .map((id) => opcoes?.empresas.find((e) => e.id === id)?.nome ?? 'Empresa')
        .join(', '),
    );
  } else partes.push('Grupo');
  if (f.cidade) partes.push(f.cidade);
  if (f.departamento) {
    partes.push(opcoes?.departamentos.find((d) => d.id === f.departamento)?.nome ?? 'Setor');
  }
  partes.push(periodo.rotulo.replace(' (mês atual em andamento)', ''));
  return partes.join(' · ');
}

/** href com mudanças nos searchParams (valor vazio/undefined apaga a chave). */
export function hrefCom(
  caminho: string,
  busca: Busca,
  mudancas: Record<string, string | undefined | null>,
): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(busca)) {
    const valor = um(v);
    if (valor) q.set(k, valor);
  }
  for (const [k, v] of Object.entries(mudancas)) {
    if (v) q.set(k, v);
    else q.delete(k);
  }
  const s = q.toString();
  return s ? `${caminho}?${s}` : caminho;
}

/** Só os filtros (sem aba nem visões), para levar a outra página (drill, detalhar). */
export function buscaDosFiltros(busca: Busca): Busca {
  const chaves = ['de', 'ate', 'empresa', 'cidade', 'filial_id', 'departamento'];
  return Object.fromEntries(Object.entries(busca).filter(([k]) => chaves.includes(k)));
}
