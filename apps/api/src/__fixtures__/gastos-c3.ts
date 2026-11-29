// Fixture SINTÉTICA no formato do contrato C3 (GET /indicadores/gastos), para os testes de
// metas, Nota da Frota e diretoria. Nada do Prime real: ids, cidades e valores inventados.
import {
  FonteGastos,
  agruparLinhas,
  type DimensaoGastos,
  type LinhaGastos,
  type RespostaC3,
} from '../metas/gastos.port';
import type { Recorte } from '../metas/recorte';

export const EMPRESA_A = 'ea000000-0000-4000-8000-000000000001';
export const EMPRESA_B = 'eb000000-0000-4000-8000-000000000002';
export const FILIAL_ALFA = 'fa000000-0000-4000-8000-000000000001';
export const FILIAL_BETA = 'fb000000-0000-4000-8000-000000000002';
export const DEP_SERVICOS = 'd5000000-0000-4000-8000-000000000001';
export const DEP_COMERCIAL = 'dc000000-0000-4000-8000-000000000002';

const linha = (l: LinhaGastos): LinhaGastos => l;

/** Linhas detalhadas (todas as dimensões) de outubro e novembro/2026. */
export const LINHAS_C3: LinhaGastos[] = [
  // Alfa · Serviços: novembro acima da meta de combustível
  linha({
    mes: '2026-11',
    empresa: EMPRESA_A,
    cidade: 'Alfa',
    filial: FILIAL_ALFA,
    departamento: DEP_SERVICOS,
    categoria: 'combustivel',
    combustivel: 'diesel',
    frota: 'propria',
    valor: 5500,
    litros: 990,
  }),
  linha({
    mes: '2026-11',
    empresa: EMPRESA_A,
    cidade: 'Alfa',
    filial: FILIAL_ALFA,
    departamento: DEP_SERVICOS,
    categoria: 'manutencao',
    combustivel: null,
    frota: 'propria',
    valor: 3000,
    litros: null,
  }),
  linha({
    mes: '2026-11',
    empresa: EMPRESA_A,
    cidade: 'Alfa',
    filial: FILIAL_ALFA,
    departamento: DEP_SERVICOS,
    categoria: 'locacao',
    combustivel: null,
    frota: 'locada',
    valor: 2000,
    litros: null,
  }),
  // Alfa · Comercial: dentro da meta, gasolina e etanol
  linha({
    mes: '2026-11',
    empresa: EMPRESA_A,
    cidade: 'Alfa',
    filial: FILIAL_ALFA,
    departamento: DEP_COMERCIAL,
    categoria: 'combustivel',
    combustivel: 'gasolina',
    frota: 'propria',
    valor: 1200,
    litros: 200,
  }),
  linha({
    mes: '2026-11',
    empresa: EMPRESA_A,
    cidade: 'Alfa',
    filial: FILIAL_ALFA,
    departamento: DEP_COMERCIAL,
    categoria: 'combustivel',
    combustivel: 'etanol',
    frota: 'propria',
    valor: 400,
    litros: 100,
  }),
  // Beta · Serviços
  linha({
    mes: '2026-11',
    empresa: EMPRESA_B,
    cidade: 'Beta',
    filial: FILIAL_BETA,
    departamento: DEP_SERVICOS,
    categoria: 'combustivel',
    combustivel: 'diesel',
    frota: 'propria',
    valor: 2700,
    litros: 450,
  }),
  linha({
    mes: '2026-11',
    empresa: EMPRESA_B,
    cidade: 'Beta',
    filial: FILIAL_BETA,
    departamento: DEP_SERVICOS,
    categoria: 'manutencao',
    combustivel: null,
    frota: 'propria',
    valor: 1000,
    litros: null,
  }),
  // outubro (período anterior)
  linha({
    mes: '2026-10',
    empresa: EMPRESA_A,
    cidade: 'Alfa',
    filial: FILIAL_ALFA,
    departamento: DEP_SERVICOS,
    categoria: 'combustivel',
    combustivel: 'diesel',
    frota: 'propria',
    valor: 5000,
    litros: 900,
  }),
  linha({
    mes: '2026-10',
    empresa: EMPRESA_B,
    cidade: 'Beta',
    filial: FILIAL_BETA,
    departamento: DEP_SERVICOS,
    categoria: 'combustivel',
    combustivel: 'diesel',
    frota: 'propria',
    valor: 2000,
    litros: 400,
  }),
];

export const ORIGEM_C3: RespostaC3['origem'] = {
  combustivel: 'prime',
  manutencao: 'planilha',
  locacao: 'simulado',
};

/** FonteGastos falsa: filtra as linhas pelo recorte e agrupa como a C3. */
export class FonteGastosFalsa extends FonteGastos {
  constructor(private readonly linhas: LinhaGastos[] = LINHAS_C3) {
    super();
  }

  gastos(recorte: Recorte, agrupar: readonly DimensaoGastos[]): Promise<RespostaC3> {
    const meses = new Set(recorte.meses.map((m) => m.toISOString().slice(0, 7)));
    const filtradas = this.linhas.filter(
      (l) =>
        meses.has(l.mes!) &&
        (!recorte.filialIds || recorte.filialIds.includes(l.filial!)) &&
        (!recorte.empresaIds || recorte.empresaIds.includes(l.empresa!)) &&
        (!recorte.departamentoIds || recorte.departamentoIds.includes(l.departamento!)),
    );
    return Promise.resolve({
      linhas: recorte.vazio ? [] : agruparLinhas(filtradas, agrupar),
      origem: ORIGEM_C3,
      simulado: true,
    });
  }
}
