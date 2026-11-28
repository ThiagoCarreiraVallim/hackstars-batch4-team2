// Planilha "Custo Operacional" do cliente (orçamento anual de uma unidade). Carrega só o
// PREVISTO das linhas de frota para `orcamentos`. Layout esperado (blocos por mês):
//
//   JANEIRO
//                                   ADM | Corporativo | Negócios Digitais | Máquinas | Peças | Serviços
//   (opcional)                      P R D | P R D | ...   → usa só a coluna P de cada área
//   COMBUSTÍVEL
//   CARTÃO (Gestão Frota preenche)                        → origem cartao_prime
//   Gasolina | Etanol | Diesel | Óleo e lubrificantes | Arla
//   Outros abastecimentos (Financeiro local preenche)     → origem financeiro_local
//   LOCAÇÃO
//   LOCADORAS CONTRATOS (Gestão Frota preenche)           → origem locadora
//   Automóvel | Caminhão | Manutenções/Multas (Localiza) | Rastreadores
//   Outras locações (Financeiro local)                    → ignorado (fora da frota)
//
// Mês, cabeçalho de áreas e seção valem até aparecer outro. Linhas de total e de outras
// categorias (mão de obra, manutenção predial...) são ignoradas. Pode haver várias abas.
// ATENÇÃO: o layout foi descrito a partir da planilha real, sem acesso ao arquivo; confira
// com um export verdadeiro antes de usar em produção.
import { ORCAMENTO_CATEGORIAS, ORCAMENTO_ORIGENS, type OrcamentoCategoria } from '@frota/domain';
import { z } from 'zod';
import { chave, parseValorPlanilha, texto } from './normalizar';
import type { ErroPlanilha, ResultadoPlanilha } from './relacao-veiculos';
import type { Aba, Celula } from './xlsx';

export const MESES = [
  'janeiro',
  'fevereiro',
  'marco',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

/** Áreas / centros de custo: código igual ao de `subunidades` (tipo centro_custo). */
export const AREAS_ORCAMENTO: Record<string, { codigo: string; nome: string }> = {
  adm: { codigo: 'adm', nome: 'ADM' },
  administrativo: { codigo: 'adm', nome: 'ADM' },
  corporativo: { codigo: 'corporativo', nome: 'Corporativo' },
  'negocios digitais': { codigo: 'negocios_digitais', nome: 'Negócios Digitais' },
  maquinas: { codigo: 'maquinas', nome: 'Máquinas' },
  pecas: { codigo: 'pecas', nome: 'Peças' },
  servicos: { codigo: 'servicos', nome: 'Serviços' },
};

type OrigemSecao = (typeof ORCAMENTO_ORIGENS)[number] | 'ignorar' | null;

const COMBUSTIVEIS: OrcamentoCategoria[] = [
  'combustivel_gasolina',
  'combustivel_etanol',
  'combustivel_diesel',
  'oleo_lubrificantes',
  'arla',
];

export function secaoDaLinha(rotulo: string): OrigemSecao | undefined {
  if (rotulo.startsWith('cartao')) return 'cartao_prime';
  if (rotulo.startsWith('outros abastecimentos')) return 'financeiro_local';
  if (rotulo.startsWith('locadoras')) return 'locadora';
  if (rotulo.startsWith('outras locacoes')) return 'ignorar';
  if (rotulo === 'combustivel' || rotulo === 'locacao') return null;
  return undefined;
}

export function categoriaDaLinha(rotulo: string): OrcamentoCategoria | null {
  if (rotulo === 'gasolina') return 'combustivel_gasolina';
  if (rotulo === 'etanol') return 'combustivel_etanol';
  if (rotulo === 'diesel') return 'combustivel_diesel';
  if (rotulo.startsWith('oleo')) return 'oleo_lubrificantes';
  if (rotulo.startsWith('arla')) return 'arla';
  if (rotulo.startsWith('automove')) return 'locacao_automovel';
  if (rotulo.startsWith('caminhao')) return 'locacao_caminhao';
  if (rotulo.startsWith('manutenc') && rotulo.includes('multa')) return 'locacao_manutencao_multa';
  if (rotulo.startsWith('rastread')) return 'rastreador';
  return null;
}

const linhaSchema = z.object({
  aba: z.string(),
  linha: z.number().int().positive(),
  /** Primeiro dia do mês (00:00 UTC). */
  competencia: z.date(),
  /** Código da área (subunidades.codigo). */
  area: z.string().min(1),
  areaNome: z.string().min(1),
  categoria: z.enum(ORCAMENTO_CATEGORIAS),
  origem: z.enum(ORCAMENTO_ORIGENS),
  previsto: z.number().nonnegative('valor negativo'),
});
export type LinhaCustoOperacional = z.output<typeof linhaSchema>;

function primeiroTexto(linha: Celula[], ate = linha.length): { indice: number; rotulo: string } {
  for (let i = 0; i < Math.min(ate, linha.length); i++) {
    const v = linha[i];
    if (typeof v === 'string' && v.trim() !== '') return { indice: i, rotulo: chave(v) };
  }
  return { indice: -1, rotulo: '' };
}

function mesDaLinha(linha: Celula[]): number | null {
  const textos = linha.map(chave).filter(Boolean);
  if (textos.length !== 1) return null;
  const k = textos[0]!.replace(/^mes:?\s*/, '').replace(/\s*\/?\s*\d{4}$/, '');
  const i = MESES.findIndex((m) => k === m || (k.length === 3 && m.startsWith(k)));
  return i >= 0 ? i : null;
}

function areasDaLinha(linha: Celula[]): Map<number, string> | null {
  const mapa = new Map<number, string>();
  let anterior: string | undefined;
  linha.forEach((c, i) => {
    const area = AREAS_ORCAMENTO[chave(c)];
    // célula mesclada repete o valor nas colunas seguintes: fica só a primeira
    if (area && area.codigo !== anterior) mapa.set(i, area.codigo);
    anterior = area?.codigo;
  });
  return mapa.size >= 2 ? mapa : null;
}

/** Linha "P R D" logo abaixo das áreas: cada área passa a ler a coluna P do seu grupo. */
function colunasPrevisto(linha: Celula[], areas: Map<number, string>): Map<number, string> | null {
  const marcas = linha.map(chave);
  if (marcas.filter((m) => m === 'p' || m === 'r' || m === 'd').length < 2) return null;
  const inicios = [...areas.keys()].sort((a, b) => a - b);
  const mapa = new Map<number, string>();
  const usadas = new Set<number>();
  marcas.forEach((m, i) => {
    if (m !== 'p') return;
    const inicio = inicios.filter((c) => c <= i).at(-1);
    if (inicio === undefined || usadas.has(inicio)) return;
    usadas.add(inicio);
    mapa.set(i, areas.get(inicio)!);
  });
  return mapa.size > 0 ? mapa : null;
}

export function importarCustoOperacional(
  abas: Aba[],
  { ano }: { ano: number },
): ResultadoPlanilha<LinhaCustoOperacional> {
  const resultado: ResultadoPlanilha<LinhaCustoOperacional> = {
    validos: [],
    erros: [],
    totalLinhas: 0,
  };
  const nomes = new Map(Object.values(AREAS_ORCAMENTO).map((a) => [a.codigo, a.nome]));
  const vistas = new Map<string, string>();
  const erro = (e: ErroPlanilha) => resultado.erros.push(e);

  for (const aba of abas) {
    let mes: number | null = null;
    let areas: Map<number, string> | null = null;
    let origem: OrigemSecao = null;

    aba.linhas.forEach((celulas, i) => {
      const linha = i + 1;
      const novoMes = mesDaLinha(celulas);
      if (novoMes !== null) {
        mes = novoMes;
        origem = null;
        return;
      }
      const novasAreas = areasDaLinha(celulas);
      if (novasAreas) {
        areas = novasAreas;
        return;
      }
      if (areas) {
        const previsto = colunasPrevisto(celulas, areas);
        if (previsto) {
          areas = previsto;
          return;
        }
      }
      const primeiraArea = areas ? Math.min(...(areas as Map<number, string>).keys()) : undefined;
      const { rotulo } = primeiroTexto(celulas, primeiraArea);
      if (!rotulo) return;
      const secao = secaoDaLinha(rotulo);
      if (secao !== undefined) {
        origem = secao;
        return;
      }
      const categoria = categoriaDaLinha(rotulo);
      if (!categoria || origem === 'ignorar') return;

      resultado.totalLinhas++;
      if (mes === null || !areas || origem === null) {
        erro({
          aba: aba.nome,
          linha,
          mensagens: [
            `linha "${texto(celulas[primeiroTexto(celulas).indice])}" fora de um bloco de mês, áreas e seção (cartão, outros abastecimentos, locadoras)`,
          ],
        });
        return;
      }
      const ehCombustivel = COMBUSTIVEIS.includes(categoria);
      if (ehCombustivel === (origem === 'locadora')) {
        erro({
          aba: aba.nome,
          linha,
          mensagens: [`"${rotulo}" não pertence à seção ${origem}`],
        });
        return;
      }
      const mensagens: string[] = [];
      const linhasValidas: LinhaCustoOperacional[] = [];
      for (const [coluna, area] of areas as Map<number, string>) {
        const valor = parseValorPlanilha(celulas[coluna]);
        if (valor === null) continue;
        const candidato = linhaSchema.safeParse({
          aba: aba.nome,
          linha,
          competencia: new Date(Date.UTC(ano, mes, 1)),
          area,
          areaNome: nomes.get(area) ?? area,
          categoria,
          origem,
          previsto: valor,
        });
        if (valor === undefined) mensagens.push(`${nomes.get(area)}: valor não numérico`);
        else if (!candidato.success) mensagens.push(`${nomes.get(area)}: valor negativo`);
        else {
          const k = `${mes}|${area}|${categoria}|${origem}`;
          const anterior = vistas.get(k);
          if (anterior) mensagens.push(`${nomes.get(area)}: linha repetida (já em ${anterior})`);
          else {
            vistas.set(k, `${aba.nome}, linha ${linha}`);
            linhasValidas.push(candidato.data);
          }
        }
      }
      if (mensagens.length > 0) erro({ aba: aba.nome, linha, mensagens });
      else resultado.validos.push(...linhasValidas);
    });
  }
  return resultado;
}
