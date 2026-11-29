// Planilha "Custo Operacional" do cliente (orçamento anual de uma unidade). Carrega o PREVISTO
// e o REALIZADO das linhas de frota para `orcamentos`. Layout esperado (blocos por mês):
//
//   JANEIRO
//                                   ADM | Corporativo | Negócios Digitais | Máquinas | Peças | Serviços
//   (opcional)                      P R D | P R D | ...   → P = previsto, R = realizado, D ignorada
//   COMBUSTÍVEL
//   CARTÃO (Gestão Frota preenche)                        → origem cartao_prime
//   Gasolina | Etanol | Diesel | Óleo e lubrificantes | Arla
//   Outros abastecimentos (Financeiro local preenche)     → origem financeiro_local
//   (combustíveis e também "Manutenção de veículos")
//   LOCAÇÃO
//   LOCADORAS CONTRATOS (Gestão Frota preenche)           → origem locadora
//   Automóvel | Caminhão | Manutenções/Multas (Localiza) | Rastreadores
//   Outras locações (Financeiro local)                    → ignorado (fora da frota)
//   MANUTENÇÃO                                            → origem financeiro_local
//   Manutenção de veículos | Manutenção frota própria     → manutencao_frota
//
// Sem a linha P R D há um valor por área e quem envia diz o que ele é (`valores`, padrão
// previsto). Mês, cabeçalho de áreas e seção valem até aparecer outro. Linhas de total, mão de
// obra e manutenção predial são ignoradas sem aviso. Pode haver várias abas.
// ATENÇÃO: o layout foi descrito a partir da planilha real, sem acesso ao arquivo. Por isso o
// que não é reconhecido vira AVISO (não erro): célula de área desconhecida no cabeçalho
// (`coluna ignorada`) e rótulo desconhecido dentro de uma seção (`linha ignorada`). A prévia
// mostra o que ficou de fora; confira com um export verdadeiro antes de usar em produção.
import { ORCAMENTO_CATEGORIAS, ORCAMENTO_ORIGENS, type OrcamentoCategoria } from '@frota/domain';
import { z } from 'zod';
import { chave, parseValorPlanilha, texto } from './normalizar';
import { avisoColunaIgnorada, type ErroPlanilha, type ResultadoPlanilha } from './relacao-veiculos';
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

/** O que é o valor único de cada área quando a planilha não tem a linha P R D. */
export const VALORES_PLANILHA = ['previsto', 'realizado'] as const;
export type ValoresPlanilha = (typeof VALORES_PLANILHA)[number];

/** Áreas / centros de custo: código igual ao de `subunidades` (tipo centro_custo). */
export const AREAS_ORCAMENTO: Record<string, { codigo: string; nome: string }> = {
  adm: { codigo: 'adm', nome: 'ADM' },
  administrativo: { codigo: 'adm', nome: 'ADM' },
  diretoria: { codigo: 'adm', nome: 'ADM' },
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

const MARCAS_PRD = new Set(['p', 'r', 'd']);

export function secaoDaLinha(rotulo: string): OrigemSecao | undefined {
  if (rotulo.startsWith('cartao')) return 'cartao_prime';
  if (rotulo.startsWith('outros abastecimentos')) return 'financeiro_local';
  if (rotulo.startsWith('locadoras')) return 'locadora';
  if (rotulo.startsWith('outras locacoes')) return 'ignorar';
  if (rotulo === 'manutencao') return 'financeiro_local';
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
  if (
    rotulo.startsWith('manutenc') &&
    /veicul|frota|oficina/.test(rotulo) &&
    !rotulo.includes('predial')
  ) {
    return 'manutencao_frota';
  }
  if (rotulo.startsWith('rastread')) return 'rastreador';
  return null;
}

/** Total, mão de obra e manutenção predial: fora da frota, ignoradas sem aviso. */
export function linhaIgnoradaSemAviso(rotulo: string): boolean {
  return rotulo.includes('total') || /^mao\W*de\W*obra/.test(rotulo) || rotulo.includes('predial');
}

/** Seção onde a categoria pode aparecer (`manutencao` = seção aberta pelo título MANUTENÇÃO). */
function categoriaNaSecao(
  categoria: OrcamentoCategoria,
  origem: (typeof ORCAMENTO_ORIGENS)[number],
  manutencao: boolean,
): boolean {
  if (categoria === 'manutencao_frota') return origem === 'financeiro_local';
  if (manutencao) return false;
  return COMBUSTIVEIS.includes(categoria) ? origem !== 'locadora' : origem === 'locadora';
}

const valorSchema = z.number().nonnegative('valor negativo').nullable();

const linhaSchema = z
  .object({
    aba: z.string(),
    linha: z.number().int().positive(),
    /** Primeiro dia do mês (00:00 UTC). */
    competencia: z.date(),
    /** Código da área (subunidades.codigo). */
    area: z.string().min(1),
    areaNome: z.string().min(1),
    categoria: z.enum(ORCAMENTO_CATEGORIAS),
    origem: z.enum(ORCAMENTO_ORIGENS),
    previsto: valorSchema,
    realizado: valorSchema,
  })
  .refine((l) => l.previsto !== null || l.realizado !== null, 'sem previsto nem realizado');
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

/** Linha de áreas: coluna de início → código; `desconhecidas` = outras células do cabeçalho. */
function areasDaLinha(
  linha: Celula[],
): { mapa: Map<number, string>; desconhecidas: Celula[] } | null {
  const mapa = new Map<number, string>();
  let anterior: string | undefined;
  linha.forEach((c, i) => {
    const area = AREAS_ORCAMENTO[chave(c)];
    // célula mesclada repete o valor nas colunas seguintes: fica só a primeira
    if (area && area.codigo !== anterior) mapa.set(i, area.codigo);
    anterior = area?.codigo;
  });
  if (mapa.size < 2) return null;
  const primeira = Math.min(...mapa.keys());
  const desconhecidas = linha.filter((c, i) => {
    const k = chave(c);
    // antes da 1ª área fica a coluna de rótulo (ex.: o mês ou "Descrição")
    return i > primeira && k !== '' && !AREAS_ORCAMENTO[k] && !MARCAS_PRD.has(k);
  });
  return { mapa, desconhecidas };
}

interface ColunasArea {
  codigo: string;
  previsto?: number;
  realizado?: number;
}

/** Linha "P R D" logo abaixo das áreas: P e R de cada área, na ordem das áreas. */
function colunasPorArea(linha: Celula[], areas: Map<number, string>): ColunasArea[] | null {
  const marcas = linha.map(chave);
  if (marcas.filter((m) => MARCAS_PRD.has(m)).length < 2) return null;
  const inicios = [...areas.keys()].sort((a, b) => a - b);
  const porInicio = new Map<number, ColunasArea>(
    inicios.map((i) => [i, { codigo: areas.get(i)! }]),
  );
  marcas.forEach((m, i) => {
    if (m !== 'p' && m !== 'r') return;
    const inicio = inicios.filter((c) => c <= i).at(-1);
    if (inicio === undefined) return;
    const area = porInicio.get(inicio)!;
    const campo = m === 'p' ? 'previsto' : 'realizado';
    if (area[campo] === undefined) area[campo] = i;
  });
  const lista = [...porInicio.values()].filter(
    (a) => a.previsto !== undefined || a.realizado !== undefined,
  );
  return lista.length > 0 ? lista : null;
}

/**
 * Colunas de previsto (P) e realizado (R) de cada área, a partir da linha "P R D".
 * `null` = a linha não é de P R D.
 */
export function colunasValores(
  linha: Celula[],
  areas: Map<number, string>,
): { previsto: Map<number, string>; realizado: Map<number, string> } | null {
  const lista = colunasPorArea(linha, areas);
  if (!lista) return null;
  const previsto = new Map<number, string>();
  const realizado = new Map<number, string>();
  for (const a of lista) {
    if (a.previsto !== undefined) previsto.set(a.previsto, a.codigo);
    if (a.realizado !== undefined) realizado.set(a.realizado, a.codigo);
  }
  return { previsto, realizado };
}

function colunasUnicas(areas: Map<number, string>, valores: ValoresPlanilha): ColunasArea[] {
  return [...areas.entries()]
    .sort(([a], [b]) => a - b)
    .map(([coluna, codigo]) =>
      valores === 'previsto' ? { codigo, previsto: coluna } : { codigo, realizado: coluna },
    );
}

export function importarCustoOperacional(
  abas: Aba[],
  { ano, valores = 'previsto' }: { ano: number; valores?: ValoresPlanilha },
): ResultadoPlanilha<LinhaCustoOperacional> {
  const resultado: ResultadoPlanilha<LinhaCustoOperacional> = {
    validos: [],
    erros: [],
    avisos: [],
    totalLinhas: 0,
  };
  const nomes = new Map(Object.values(AREAS_ORCAMENTO).map((a) => [a.codigo, a.nome]));
  const vistas = new Map<string, string>();
  const erro = (e: ErroPlanilha) => resultado.erros.push(e);

  for (const aba of abas) {
    let mes: number | null = null;
    let areas: Map<number, string> | null = null;
    let colunas: ColunasArea[] | null = null;
    let comPrd = false;
    let origem: OrigemSecao = null;
    let secaoManutencao = false;
    const colunasAvisadas = new Set<string>();

    aba.linhas.forEach((celulas, i) => {
      const linha = i + 1;
      const novoMes = mesDaLinha(celulas);
      if (novoMes !== null) {
        mes = novoMes;
        origem = null;
        secaoManutencao = false;
        return;
      }
      const novasAreas = areasDaLinha(celulas);
      if (novasAreas) {
        areas = novasAreas.mapa;
        colunas = colunasUnicas(novasAreas.mapa, valores);
        comPrd = false;
        for (const c of novasAreas.desconhecidas) {
          if (colunasAvisadas.has(chave(c))) continue;
          colunasAvisadas.add(chave(c));
          resultado.avisos.push(avisoColunaIgnorada(c, aba.nome));
        }
        return;
      }
      if (areas) {
        const prd = colunasPorArea(celulas, areas);
        if (prd) {
          colunas = prd;
          comPrd = true;
          return;
        }
      }
      const primeiraArea = areas ? Math.min(...(areas as Map<number, string>).keys()) : undefined;
      const { indice, rotulo } = primeiroTexto(celulas, primeiraArea);
      if (!rotulo) return;
      const secao = secaoDaLinha(rotulo);
      if (secao !== undefined) {
        origem = secao;
        secaoManutencao = rotulo === 'manutencao';
        return;
      }
      if (origem === 'ignorar' || linhaIgnoradaSemAviso(rotulo)) return;
      const categoria = categoriaDaLinha(rotulo);
      if (!categoria) {
        if (origem !== null) {
          resultado.avisos.push(
            `linha ignorada: "${texto(celulas[indice])}" (aba ${aba.nome}, linha ${linha})`,
          );
        }
        return;
      }

      resultado.totalLinhas++;
      if (mes === null || !colunas || origem === null) {
        erro({
          aba: aba.nome,
          linha,
          mensagens: [
            `linha "${texto(celulas[primeiroTexto(celulas).indice])}" fora de um bloco de mês, áreas e seção (cartão, outros abastecimentos, locadoras, manutenção)`,
          ],
        });
        return;
      }
      const origemValida: (typeof ORCAMENTO_ORIGENS)[number] = origem;
      if (!categoriaNaSecao(categoria, origemValida, secaoManutencao)) {
        erro({
          aba: aba.nome,
          linha,
          mensagens: [
            `"${rotulo}" não pertence à seção ${secaoManutencao ? 'manutencao' : origemValida}`,
          ],
        });
        return;
      }
      const mensagens: string[] = [];
      const linhasValidas: LinhaCustoOperacional[] = [];
      for (const area of colunas as ColunasArea[]) {
        const nome = nomes.get(area.codigo) ?? area.codigo;
        const ler = (coluna: number | undefined) =>
          coluna === undefined ? null : parseValorPlanilha(celulas[coluna]);
        const lidos = { previsto: ler(area.previsto), realizado: ler(area.realizado) };
        if (lidos.previsto === null && lidos.realizado === null) continue;
        const problemas: string[] = [];
        for (const campo of VALORES_PLANILHA) {
          const v = lidos[campo];
          const rotuloArea = comPrd ? `${nome} (${campo === 'previsto' ? 'P' : 'R'})` : nome;
          if (v === undefined) problemas.push(`${rotuloArea}: valor não numérico`);
          else if (v !== null && v < 0) problemas.push(`${rotuloArea}: valor negativo`);
        }
        if (problemas.length > 0) {
          mensagens.push(...problemas);
          continue;
        }
        const candidato = linhaSchema.parse({
          aba: aba.nome,
          linha,
          competencia: new Date(Date.UTC(ano, mes, 1)),
          area: area.codigo,
          areaNome: nome,
          categoria,
          origem: origemValida,
          previsto: lidos.previsto,
          realizado: lidos.realizado,
        });
        const k = `${mes}|${area.codigo}|${categoria}|${origemValida}`;
        const anterior = vistas.get(k);
        if (anterior) mensagens.push(`${nome}: linha repetida (já em ${anterior})`);
        else {
          vistas.set(k, `${aba.nome}, linha ${linha}`);
          linhasValidas.push(candidato);
        }
      }
      if (mensagens.length > 0) erro({ aba: aba.nome, linha, mensagens });
      else resultado.validos.push(...linhasValidas);
    });
  }
  return resultado;
}
