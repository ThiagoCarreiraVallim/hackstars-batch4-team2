// Adaptador da porta FonteGastos para o serviço da C3 (GET /indicadores/gastos), chamado em
// processo. O recorte já vem cruzado com o escopo da pessoa (C4), por isso a chamada vai como
// token de serviço (sem nova restrição).
import { Injectable } from '@nestjs/common';
import { SERVICO } from '../auth/usuario-atual';
import { IndicadoresService } from '../indicadores/indicadores.service';
import type { DimensaoGasto, FiltrosGastos } from '../indicadores/indicadores.schema';
import {
  FonteGastos,
  agruparLinhas,
  type CategoriaGasto,
  type DimensaoGastos,
  type LinhaGastos,
  type RespostaC3,
} from './gastos.port';
import { chaveMes, type Recorte } from './recorte';

type LinhaC3 = Record<string, string | number | null>;

const texto = (v: string | number | null | undefined) =>
  v === null || v === undefined ? null : String(v);

/** Linha da C3 (nomes + ids) → linha da porta (ids). */
export function paraLinhaGastos(l: LinhaC3, dims: readonly DimensaoGastos[]): LinhaGastos {
  const saida: LinhaGastos = {
    valor: Number(l.valor ?? 0),
    litros: l.litros === null || l.litros === undefined ? null : Number(l.litros),
  };
  for (const d of dims) {
    if (d === 'mes') saida.mes = texto(l.mes) ?? undefined;
    if (d === 'empresa') saida.empresa = texto(l.empresaId);
    if (d === 'cidade') saida.cidade = texto(l.cidade) ?? undefined;
    if (d === 'filial') saida.filial = texto(l.filialId) ?? undefined;
    if (d === 'departamento') saida.departamento = texto(l.departamentoId);
    if (d === 'categoria') saida.categoria = (texto(l.categoria) ?? undefined) as CategoriaGasto;
    if (d === 'combustivel') saida.combustivel = texto(l.combustivel);
    if (d === 'frota') saida.frota = (texto(l.frota) ?? undefined) as LinhaGastos['frota'];
  }
  return saida;
}

const VAZIO: RespostaC3 = {
  linhas: [],
  origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
  simulado: false,
};

@Injectable()
export class GastosDoIndicadores extends FonteGastos {
  constructor(private readonly c3: IndicadoresService) {
    super();
  }

  async gastos(recorte: Recorte, agrupar: readonly DimensaoGastos[]): Promise<RespostaC3> {
    if (recorte.vazio) return VAZIO;
    // a C3 filtra uma filial e um departamento por vez; lista maior (escopo C4) filtra aqui
    const varias = (ids?: string[]) => !!ids && ids.length > 1;
    const dims = [...agrupar];
    if (varias(recorte.filialIds) && !dims.includes('filial')) dims.push('filial');
    if (varias(recorte.departamentoIds) && !dims.includes('departamento'))
      dims.push('departamento');
    const filtros = {
      de: chaveMes(recorte.meses[0]!),
      ate: chaveMes(recorte.meses.at(-1)!),
      empresa: recorte.empresaIds?.join(','),
      cidade: recorte.cidade,
      filialId: recorte.filialIds?.length === 1 ? recorte.filialIds[0] : undefined,
      departamento: recorte.departamentoIds?.length === 1 ? recorte.departamentoIds[0] : undefined,
      agrupar: (dims.length ? dims : ['categoria']).join(','),
    } satisfies FiltrosGastos;
    const resp = await this.c3.gastos(filtros, SERVICO);
    let linhas = resp.linhas.map((l) => paraLinhaGastos(l, dims as DimensaoGasto[]));
    if (varias(recorte.filialIds)) {
      linhas = linhas.filter((l) => l.filial && recorte.filialIds!.includes(l.filial));
    }
    if (varias(recorte.departamentoIds)) {
      linhas = linhas.filter(
        (l) => l.departamento && recorte.departamentoIds!.includes(l.departamento),
      );
    }
    const origem = resp.origem as RespostaC3['origem'];
    return {
      linhas: agruparLinhas(linhas, agrupar),
      origem,
      simulado: origem.manutencao === 'simulado' || origem.locacao === 'simulado',
    };
  }
}
