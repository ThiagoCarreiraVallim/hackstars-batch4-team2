// Carrega os indicadores do "Antes x depois" pela API; erro vira estado de erro na tela.
import type { IndicadoresApi } from '../metas/api';
import { buscarIndicadores, type IndicadoresAntesDepois } from './api';

export interface BuscaAntesDepois {
  processo?: string;
  filial_id?: string;
  departamento?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: string | undefined) => (v && UUID.test(v) ? v : undefined);

export async function carregarAntesDepois(
  api: Pick<IndicadoresApi, 'get'>,
  b: BuscaAntesDepois,
): Promise<{ ok: true; indicadores: IndicadoresAntesDepois } | { ok: false; erro: string }> {
  try {
    const indicadores = await buscarIndicadores(api, {
      filialId: uuid(b.filial_id),
      departamento: uuid(b.departamento),
    });
    return { ok: true, indicadores };
  } catch (error) {
    return {
      ok: false,
      erro: error instanceof Error && error.message ? error.message : 'Não foi possível carregar.',
    };
  }
}
