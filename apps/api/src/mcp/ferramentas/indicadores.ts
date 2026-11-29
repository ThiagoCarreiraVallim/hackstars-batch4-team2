// Gastos e bloqueios do C3, economia de combustível (#69) e as opções de filtro do escopo.
import { COMBUSTIVEIS, centavos, type ArtefatoDe } from '@frota/domain';
import { z } from 'zod';
import { escopoDaSessao } from '../../auth/escopo';
import type { EconomiaService } from '../../economia/economia.service';
import { filtrosEconomiaSchema } from '../../economia/economia.schema';
import {
  CATEGORIAS_GASTO,
  filtrosBloqueiosSchema,
  filtrosGastosSchema,
  type CategoriaGasto,
  type LinhaBruta,
} from '../../indicadores/indicadores.schema';
import type { IndicadoresService } from '../../indicadores/indicadores.service';
import {
  areaEntrada,
  ferramenta,
  numero,
  periodoBr,
  periodoEntrada,
  reais,
  resolverPeriodo,
  type Ferramenta,
} from '../ferramenta';

export const ROTULO_CATEGORIA: Record<CategoriaGasto, string> = {
  combustivel: 'Combustível',
  manutencao: 'Manutenção',
  locacao: 'Locação',
};

const GRUPOS_GASTO = ['mes', 'empresa', 'filial', 'departamento', 'combustivel'] as const;
const GRUPOS_BLOQUEIO = ['regra', 'mes', 'filial', 'departamento', 'veiculo'] as const;

/** Rótulo e id do grupo de uma linha do C3. */
function grupoDe(l: LinhaBruta, dim: string): { rotulo: string; id?: string } {
  const texto = (v: unknown, padrao: string) =>
    v === null || v === undefined ? padrao : String(v);
  switch (dim) {
    case 'empresa':
      return { rotulo: texto(l.empresa, 'Sem empresa'), id: (l.empresaId as string) ?? undefined };
    case 'filial':
      return { rotulo: texto(l.filial, 'Sem unidade'), id: (l.filialId as string) ?? undefined };
    case 'departamento':
      return {
        rotulo: texto(l.departamento, 'Sem setor'),
        id: (l.departamentoId as string) ?? undefined,
      };
    case 'veiculo':
      return { rotulo: texto(l.veiculo, 'Sem veículo'), id: (l.veiculoId as string) ?? undefined };
    case 'regra':
      return { rotulo: texto(l.regraRotulo ?? l.regra, 'Outro motivo') };
    default:
      return { rotulo: texto(l[dim], 'Não informado') };
  }
}

const filtrosArea = (a: { empresaId?: string; filialId?: string; departamentoId?: string }) => ({
  empresa: a.empresaId,
  filialId: a.filialId,
  departamento: a.departamentoId,
});

function topo(bars: { label: string; value: number }[], formatar: (n: number) => string, n = 3) {
  return [...bars]
    .sort((a, b) => b.value - a.value)
    .slice(0, n)
    .map((b) => `${b.label} (${formatar(b.value)})`)
    .join(', ');
}

export function ferramentasIndicadores(deps: {
  indicadores: IndicadoresService;
  economia: EconomiaService;
}): Ferramenta[] {
  const { indicadores, economia } = deps;

  const gastos = ferramenta({
    nome: 'gastos_por_periodo',
    titulo: 'Gastos por período',
    descricao:
      'Gasto da frota (combustível, manutenção e locação) no período, agrupado por mês, empresa, unidade (filial), setor (departamento) ou combustível. Filtra por categoria e por combustível (ex.: diesel). Valores em centavos no artefato.',
    entrada: z.object({
      ...periodoEntrada,
      ...areaEntrada,
      agrupar: z.enum(GRUPOS_GASTO).default('mes').describe('Como agrupar as barras.'),
      categoria: z.enum(CATEGORIAS_GASTO).optional().describe('Só uma categoria de gasto.'),
      combustivel: z
        .enum(COMBUSTIVEIS)
        .optional()
        .describe('Só um combustível (implica categoria combustivel).'),
    }),
    artefato: 'bars',
    escopos: ['painel:ler'],
    async executar(args, { usuario, agora }) {
      const periodo = resolverPeriodo(args, agora);
      const dims = [...new Set([args.agrupar, 'categoria', 'combustivel'])];
      const filtros = filtrosGastosSchema.parse({
        ...periodo,
        ...filtrosArea(args),
        agrupar: dims.join(','),
      });
      const r = await indicadores.gastos(filtros, usuario);
      const categoria = args.combustivel ? 'combustivel' : args.categoria;
      const linhas = r.linhas.filter(
        (l) =>
          (!categoria || l.categoria === categoria) &&
          (!args.combustivel || l.combustivel === args.combustivel) &&
          (args.agrupar !== 'combustivel' || l.categoria === 'combustivel'),
      );
      const somas = new Map<string, { label: string; id?: string; serie: string; reais: number }>();
      const porCategoria = new Map<string, number>();
      let litros = 0;
      for (const l of linhas) {
        const g = grupoDe(l, args.agrupar);
        const serie = ROTULO_CATEGORIA[l.categoria as CategoriaGasto] ?? String(l.categoria);
        const chave = `${g.rotulo}|${g.id ?? ''}|${serie}`;
        const atual = somas.get(chave) ?? { label: g.rotulo, id: g.id, serie, reais: 0 };
        atual.reais += Number(l.valor);
        somas.set(chave, atual);
        porCategoria.set(serie, (porCategoria.get(serie) ?? 0) + Number(l.valor));
        litros += Number(l.litros ?? 0);
      }
      const bars = [...somas.values()].map((s) => ({
        label: s.label,
        value: centavos(s.reais),
        series: s.serie,
        ...(s.id ? { id: s.id } : {}),
      }));
      const total = centavos([...porCategoria.values()].reduce((a, b) => a + b, 0));
      const simulado = r.origem.manutencao === 'simulado' || r.origem.locacao === 'simulado';
      const artefato: ArtefatoDe<'bars'> = {
        kind: 'bars',
        title: args.combustivel ? `Gasto com ${args.combustivel}` : 'Gastos da frota',
        subtitle: `Total ${reais(total)}`,
        period: { from: periodo.de, to: periodo.ate },
        unit: 'centavos',
        series: [...porCategoria.keys()],
        bars,
        ...(simulado && categoria !== 'combustivel'
          ? { simulado: true, note: 'Manutenção e locação com dados simulados.' }
          : {}),
      };
      const partes = [...porCategoria].map(([s, v]) => `${s} ${reais(centavos(v))}`).join(', ');
      const agrupado = new Map<string, number>();
      for (const b of bars) agrupado.set(b.label, (agrupado.get(b.label) ?? 0) + b.value);
      const maiores = topo(
        [...agrupado].map(([label, value]) => ({ label, value })),
        reais,
      );
      const resumo = linhas.length
        ? `Gasto de ${periodoBr(periodo)}: ${reais(total)}${partes ? ` (${partes})` : ''}.` +
          (litros > 0 ? ` ${numero(litros, 1)} L de combustível.` : '') +
          (args.agrupar !== 'mes' && maiores ? ` Maiores: ${maiores}.` : '')
        : `Nenhum gasto encontrado em ${periodoBr(periodo)} com esses filtros.`;
      return { resumo, artefato };
    },
  });

  const bloqueios = ferramenta({
    nome: 'bloqueios_por_periodo',
    titulo: 'Bloqueios de abastecimento',
    descricao:
      'Tentativas de abastecimento recusadas no período, agrupadas pela regra que bloqueou, por mês, unidade, setor ou veículo.',
    entrada: z.object({
      ...periodoEntrada,
      ...areaEntrada,
      agrupar: z.enum(GRUPOS_BLOQUEIO).default('regra').describe('Como agrupar as barras.'),
    }),
    artefato: 'bars',
    escopos: ['painel:ler'],
    async executar(args, { usuario, agora }) {
      const periodo = resolverPeriodo(args, agora);
      const filtros = filtrosBloqueiosSchema.parse({
        ...periodo,
        ...filtrosArea(args),
        agrupar: args.agrupar,
      });
      const { linhas } = await indicadores.bloqueios(filtros, usuario);
      const bars = linhas.map((l) => {
        const g = grupoDe(l, args.agrupar);
        return { label: g.rotulo, value: Number(l.quantidade), ...(g.id ? { id: g.id } : {}) };
      });
      const total = bars.reduce((s, b) => s + b.value, 0);
      const artefato: ArtefatoDe<'bars'> = {
        kind: 'bars',
        title: 'Bloqueios de abastecimento',
        subtitle: `${total} tentativas recusadas`,
        period: { from: periodo.de, to: periodo.ate },
        unit: 'quantidade',
        bars,
      };
      const resumo = total
        ? `${total} abastecimentos recusados em ${periodoBr(periodo)}. Mais frequentes: ${topo(bars, (n) => String(n))}.`
        : `Nenhum abastecimento recusado em ${periodoBr(periodo)} com esses filtros.`;
      return { resumo, artefato };
    },
  });

  const economiaCombustivel = ferramenta({
    nome: 'economia_combustivel',
    titulo: 'Economia de combustível',
    descricao:
      'Quanto a frota economizaria abastecendo nos postos mais baratos da rede na mesma cidade e combustível (cenário conservador = p25 da rede; máximo = menor preço).',
    entrada: z.object({ ...periodoEntrada, ...areaEntrada }),
    artefato: 'metric',
    escopos: ['painel:ler'],
    async executar(args, { usuario, agora }) {
      const periodo = resolverPeriodo(args, agora);
      const r = await economia.economia(
        filtrosEconomiaSchema.parse({ ...periodo, ...filtrosArea(args) }),
        usuario,
        agora,
      );
      const { kpis, cobertura } = r;
      const conservadora = centavos(kpis.economiaConservadora);
      const artefato: ArtefatoDe<'metric'> = {
        kind: 'metric',
        title: 'Economia potencial de combustível',
        subtitle: 'Cenário conservador (p25 da rede)',
        period: { from: r.de, to: r.ate },
        value: conservadora,
        unit: 'centavos',
        compare: [
          { label: 'Gasto com combustível', value: centavos(kpis.gasto), unit: 'centavos' },
          { label: 'Economia máxima', value: centavos(kpis.economiaMaxima), unit: 'centavos' },
          {
            label: 'Economia conservadora (%)',
            value: kpis.percentualConservadora,
            unit: 'percentual',
          },
          { label: 'Economia máxima (%)', value: kpis.percentualMaxima, unit: 'percentual' },
        ],
        note: `${cobertura.abastecimentosComReferencia} de ${cobertura.total} abastecimentos com preço de referência na rede.`,
      };
      const cidades = r.porCidade
        .filter((c) => (c.economiaMes ?? 0) > 0)
        .sort((a, b) => (b.economiaMes ?? 0) - (a.economiaMes ?? 0))
        .slice(0, 3)
        .map((c) => `${c.cidade}/${c.combustivel} ${reais(centavos(c.economiaMes ?? 0))}`)
        .join(', ');
      const resumo =
        `Em ${periodoBr(periodo)}, gasto de ${reais(centavos(kpis.gasto))} com combustível. ` +
        `Economia possível: ${reais(conservadora)} (${numero(kpis.percentualConservadora, 1)} %, conservador) ` +
        `a ${reais(centavos(kpis.economiaMaxima))} (máximo).` +
        (cidades ? ` Onde mais economizar em ${r.mesCidade}: ${cidades}.` : '');
      return { resumo, artefato };
    },
  });

  const opcoes = ferramenta({
    nome: 'opcoes_filtro',
    titulo: 'Empresas, unidades e setores',
    descricao:
      'Empresas, unidades (filiais) e setores (departamentos) que a pessoa pode ver, com os ids para os filtros das outras ferramentas. Use `busca` para achar um nome (ex.: "Sorriso").',
    entrada: z.object({
      busca: z.string().trim().min(1).max(80).optional().describe('Trecho do nome ou da cidade.'),
      tipo: z.enum(['empresa', 'filial', 'departamento']).optional(),
    }),
    artefato: 'list',
    escopos: ['painel:ler'],
    async executar(args, { usuario }) {
      const o = await indicadores.opcoes(usuario);
      // C4: com área restrita, só as empresas das filiais que a pessoa vê
      const restrito = escopoDaSessao(usuario).filialIds !== undefined;
      const empresasDasFiliais = new Set(o.filiais.map((f) => f.empresaId));
      const empresas = restrito
        ? o.empresas.filter((e) => empresasDasFiliais.has(e.id))
        : o.empresas;
      const semAcento = (s: string) =>
        s
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
      const casa = (...t: (string | null)[]) =>
        !args.busca || t.some((x) => x && semAcento(x).includes(semAcento(args.busca!)));
      const itens: ArtefatoDe<'list'>['items'] = [
        ...empresas
          .filter((e) => casa(e.nome, e.codigo))
          .map((e) => ({ id: e.id, title: e.nome, status: 'empresa' })),
        ...o.filiais
          .filter((f) => casa(f.nome, f.cidade, f.unidadePrime))
          .map((f) => ({ id: f.id, title: f.nome, subtitle: f.cidade, status: 'filial' })),
        ...o.departamentos
          .filter((d) => casa(d.nome, d.codigo))
          .map((d) => ({ id: d.id, title: d.nome, status: 'departamento' })),
      ].filter((i) => !args.tipo || i.status === args.tipo);
      const artefato: ArtefatoDe<'list'> = {
        kind: 'list',
        title: 'Empresas, unidades e setores',
        items: itens.slice(0, 200),
        total: itens.length,
      };
      // o modelo precisa dos ids: vão no texto enquanto couberem
      const linhas: string[] = [];
      let tamanho = 0;
      for (const i of itens) {
        const l = `${i.status} ${i.title}${i.subtitle ? ` (${i.subtitle})` : ''}: ${i.id}`;
        if (tamanho + l.length > 480) break;
        linhas.push(l);
        tamanho += l.length + 2;
      }
      const resto = itens.length - linhas.length;
      const resumo = itens.length
        ? `${linhas.join('; ')}${resto > 0 ? `; e mais ${resto} (refine com busca).` : '.'}`
        : 'Nada encontrado com essa busca na área desta pessoa.';
      return { resumo, artefato };
    },
  });

  return [gastos, bloqueios, economiaCombustivel, opcoes];
}
