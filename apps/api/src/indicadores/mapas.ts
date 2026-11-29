// Mapas fixos do C3: área do orçamento → departamento, categoria do orçamento → categoria e
// frota do indicador. Lista fechada: o SQL só usa estes valores (nunca texto da query).
import type { DepartamentoCodigo } from '@frota/domain';
import type { CategoriaGasto, Frota } from './indicadores.schema';

/** `subunidades.codigo` (área do orçamento) → `departamentos.codigo`. null = "Sem departamento". */
export const AREA_DEPARTAMENTO: Record<string, DepartamentoCodigo | null> = {
  servicos: 'servicos',
  pecas: 'pecas',
  maquinas: 'comercial',
  adm: 'administrativo',
  corporativo: 'corporativo',
  negocios_digitais: null,
};

/**
 * `orcamentos.categoria` → categoria e frota do C3. Combustíveis do orçamento ficam de fora (o
 * combustível vem do Prime). `manutencao_frota` é criada pela #51; a leitura usa `::text`.
 */
export const CATEGORIA_ORCAMENTO: Record<string, { categoria: CategoriaGasto; frota: Frota }> = {
  locacao_automovel: { categoria: 'locacao', frota: 'locada' },
  locacao_caminhao: { categoria: 'locacao', frota: 'locada' },
  rastreador: { categoria: 'locacao', frota: 'locada' },
  locacao_manutencao_multa: { categoria: 'manutencao', frota: 'locada' },
  manutencao_frota: { categoria: 'manutencao', frota: 'propria' },
};

/** Categorias do orçamento que entram no C3 como `categoria`. */
export function categoriasOrcamento(categoria: CategoriaGasto): string[] {
  return Object.entries(CATEGORIA_ORCAMENTO)
    .filter(([, v]) => v.categoria === categoria)
    .map(([k]) => k);
}
