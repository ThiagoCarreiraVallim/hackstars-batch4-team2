// Recorte de cada cartão (período, empresa, unidade e setor) e o "Abrir no painel": a tela da
// gestão que mostra o mesmo número, com o filtro global e o período na URL. O recorte sai dos
// argumentos da chamada da ferramenta (snake_case, como no `tool_calls`) e do `period` do
// artefato; no histórico só há o artefato, então a tela cai no painel pelo `kind`.
import type { EventoArtifact } from '@frota/domain';
import { comFiltroGlobal, type FiltroGlobal } from '../filtro-global/estado';
import { rotaComFiltroGlobal } from '../filtro-global/rotas';
import type { ChamadaFerramenta } from './estado';
import { mesDe, rotuloPeriodo } from './formato';

/** Nomes do filtro global por id (das opções do topo). */
export interface NomesRecorte {
  empresas: Record<string, string>;
  unidades: Record<string, string>;
  setores: Record<string, string>;
}

export const NOMES_VAZIOS: NomesRecorte = { empresas: {}, unidades: {}, setores: {} };

export interface Recorte {
  periodo: string | null;
  empresa?: string;
  unidade?: string;
  setor?: string;
}

type Periodo = 'de-ate' | 'mes' | null;

/** Ferramenta do MCP (#99) → tela equivalente e como ela lê o período. */
const TELAS: Record<string, { href: string; periodo: Periodo }> = {
  gastos_por_periodo: { href: '/gastos/total', periodo: 'de-ate' },
  bloqueios_por_periodo: { href: '/bloqueios', periodo: 'de-ate' },
  economia_combustivel: { href: '/painel/economia', periodo: 'de-ate' },
  nota_da_frota: { href: '/filiais-nota', periodo: null },
  ranking_filiais: { href: '/diretoria/ranking', periodo: null },
  metas_status: { href: '/metas', periodo: 'mes' },
  precos_rede: { href: '/precos-rede', periodo: null },
  conciliacao_km: { href: '/conciliacao', periodo: 'mes' },
  fechamento_mes: { href: '/fechamento', periodo: 'mes' },
  checklists_semana: { href: '/veiculos', periodo: null },
  chamados_resumo: { href: '/chamados', periodo: null },
  buscar_veiculo: { href: '/veiculos', periodo: null },
  ficha_veiculo: { href: '/veiculos', periodo: null },
  abastecimentos_veiculo: { href: '/veiculos', periodo: null },
};

/** Ferramentas de veículo: o item da lista abre a ficha (`/veiculos/<id>`). */
const LISTAS_DE_VEICULO = new Set(['buscar_veiculo', 'checklists_semana']);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(args: Record<string, unknown> | undefined, ...chaves: string[]): string | undefined {
  for (const c of chaves) {
    const v = args?.[c];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return undefined;
}

/** Empresa, unidade e setor pedidos na chamada (ids do opcoes_filtro). */
export function areaDaChamada(chamada?: ChamadaFerramenta): FiltroGlobal {
  const args = chamada?.args;
  const empresa = texto(args, 'empresa_id', 'empresaId');
  const filialId = texto(args, 'filial_id', 'filialId');
  const departamento = texto(args, 'departamento_id', 'departamentoId');
  return {
    empresas: empresa && UUID.test(empresa) ? [empresa] : [],
    ...(filialId && UUID.test(filialId) ? { filialId } : {}),
    ...(departamento && UUID.test(departamento) ? { departamento } : {}),
  };
}

/** Período do artefato ou, sem ele, o `de`/`ate` (AAAA-MM) da chamada. */
function periodoDe(
  a: EventoArtifact,
  chamada?: ChamadaFerramenta,
): { from: string; to: string } | undefined {
  if (a.period) return a.period;
  const de = texto(chamada?.args, 'de');
  const ate = texto(chamada?.args, 'ate');
  if (!de && !ate) return undefined;
  return { from: de ?? ate!, to: ate ?? de! };
}

export function recorteDoArtefato(
  a: EventoArtifact,
  chamada: ChamadaFerramenta | undefined,
  nomes: NomesRecorte,
): Recorte {
  const area = areaDaChamada(chamada);
  const empresa = area.empresas[0];
  return {
    periodo: rotuloPeriodo(periodoDe(a, chamada)),
    ...(empresa ? { empresa: nomes.empresas[empresa] ?? 'Empresa escolhida' } : {}),
    ...(area.filialId ? { unidade: nomes.unidades[area.filialId] ?? 'Unidade escolhida' } : {}),
    ...(area.departamento ? { setor: nomes.setores[area.departamento] ?? 'Setor escolhido' } : {}),
  };
}

/** O caminho está no menu da pessoa (mesma regra do `itemAtivo`)? */
export function rotaPermitida(caminho: string, permitidos: readonly string[]): boolean {
  return permitidos.some((h) => caminho === h || caminho.startsWith(`${h}/`));
}

function telaDoArtefato(
  a: EventoArtifact,
  chamada?: ChamadaFerramenta,
): { href: string; periodo: Periodo } | null {
  if (a.kind === 'file' || chamada?.nome === 'opcoes_filtro') return null;
  const tela = chamada ? TELAS[chamada.nome] : undefined;
  if (tela && chamada?.nome === 'ficha_veiculo' && a.kind === 'list') {
    const id = a.items[0]?.id;
    if (id && UUID.test(id)) return { href: `/veiculos/${id}`, periodo: null };
  }
  return tela ?? { href: '/painel', periodo: 'de-ate' };
}

/**
 * href do "Abrir no painel" com o filtro global e o período na URL; `null` quando não há tela
 * equivalente ou a pessoa não vê a tela (o menu já vem filtrado por permissão).
 */
export function destinoDoArtefato(
  a: EventoArtifact,
  chamada: ChamadaFerramenta | undefined,
  permitidos: readonly string[],
): string | null {
  const tela = telaDoArtefato(a, chamada);
  if (!tela || !rotaPermitida(tela.href, permitidos)) return null;
  const q = new URLSearchParams();
  const periodo = periodoDe(a, chamada);
  if (tela.periodo === 'de-ate' && periodo) {
    const de = mesDe(periodo.from);
    const ate = mesDe(periodo.to);
    if (de) q.set('de', de);
    if (ate) q.set('ate', ate);
  } else if (tela.periodo === 'mes' && periodo) {
    const mes = mesDe(periodo.to);
    if (mes) q.set('mes', mes);
  }
  const busca = q.toString();
  const href = busca ? `${tela.href}?${busca}` : tela.href;
  return rotaComFiltroGlobal(tela.href) ? comFiltroGlobal(href, areaDaChamada(chamada)) : href;
}

/** Link do item de lista para a ficha do veículo, quando a lista é de veículos. */
export function linkDoItem(
  id: string | undefined,
  chamada: ChamadaFerramenta | undefined,
  permitidos: readonly string[],
  indice: number,
): string | null {
  if (!id || !UUID.test(id) || !chamada) return null;
  const veiculo =
    LISTAS_DE_VEICULO.has(chamada.nome) || (chamada.nome === 'ficha_veiculo' && indice === 0);
  if (!veiculo || !rotaPermitida('/veiculos', permitidos)) return null;
  return `/veiculos/${id}`;
}
