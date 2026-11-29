// Nota da Frota e metas (#43) e o ranking das filiais (visão da diretoria, F13).
import { centavos, type ArtefatoDe } from '@frota/domain';
import { z } from 'zod';
import { filtrosDiretoriaSchema } from '../../diretoria/diretoria.schema';
import { podeVerDiretoria, type DiretoriaService } from '../../diretoria/diretoria.service';
import { filtrosResultadoSchema } from '../../metas/metas.schema';
import type { MetasService } from '../../metas/metas.service';
import { filtrosNotaSchema } from '../../nota-frota/nota-frota.schema';
import type { NotaFrotaService } from '../../nota-frota/nota-frota.service';
import {
  areaEntrada,
  ferramenta,
  mesBr,
  numero,
  periodoBr,
  periodoEntrada,
  resolverPeriodo,
  type Ferramenta,
} from '../ferramenta';

export const ROTULO_FAIXA: Record<string, string> = {
  boa: 'boa',
  atencao: 'atenção',
  critica: 'crítica',
  sem_dados: 'sem dados',
};

/** Filtros do recorte de metas, nota e diretoria (empresa vira lista). */
const recorte = (a: {
  de: string;
  ate: string;
  empresaId?: string;
  filialId?: string;
  departamentoId?: string;
}) => ({
  de: a.de,
  ate: a.ate,
  empresa: a.empresaId,
  filialId: a.filialId,
  departamento: a.departamentoId,
});

const pct = (n: number | null) => (n === null ? 'sem meta' : `${numero(n, 1)} %`);

export function ferramentasDesempenho(deps: {
  notas: NotaFrotaService;
  metas: MetasService;
  diretoria: DiretoriaService;
}): Ferramenta[] {
  const { notas, metas, diretoria } = deps;

  const nota = ferramenta({
    nome: 'nota_da_frota',
    titulo: 'Nota da Frota',
    descricao:
      'Nota da Frota de 0 a 100 no período (checklists em dia 30, chamados no prazo 30, cadastros completos 20, chamados com responsável 20), com os pontos de cada componente e a melhor e a pior unidade.',
    entrada: z.object({ ...periodoEntrada, ...areaEntrada }),
    artefato: 'metric',
    escopos: ['painel:ler'],
    async executar(args, { usuario, agora }) {
      const periodo = resolverPeriodo(args, agora);
      const f = filtrosNotaSchema.parse({ ...recorte({ ...args, ...periodo }), agrupar: 'filial' });
      const r = await notas.nota(f, usuario, agora);
      const { geral, itens } = r;
      const artefato: ArtefatoDe<'metric'> = {
        kind: 'metric',
        title: 'Nota da Frota',
        subtitle: `Faixa ${ROTULO_FAIXA[geral.faixa] ?? geral.faixa}`,
        period: { from: r.periodo.de, to: r.periodo.ate },
        value: geral.nota,
        unit: 'pontos',
        compare: geral.componentes.map((c) => ({
          label: `${c.rotulo} (peso ${c.peso})`,
          value: c.pontos,
          unit: 'pontos' as const,
        })),
        note: geral.motivo,
      };
      const melhor = itens[0];
      const pior = itens.length > 1 ? itens.at(-1) : undefined;
      const resumo =
        geral.nota === null
          ? `Sem dados para a Nota da Frota em ${periodoBr(periodo)}. ${geral.motivo}`
          : `Nota da Frota em ${periodoBr(periodo)}: ${numero(geral.nota, 1)} (${ROTULO_FAIXA[geral.faixa]}). ` +
            geral.componentes
              .map((c) => `${c.rotulo} ${numero(c.pontos, 1)}/${c.peso}`)
              .join('; ') +
            '.' +
            (melhor ? ` Melhor: ${melhor.rotulo} (${numero(melhor.nota ?? 0, 1)}).` : '') +
            (pior ? ` Pior: ${pior.rotulo} (${numero(pior.nota ?? 0, 1)}).` : '');
      return { resumo, artefato };
    },
  });

  const metasStatus = ferramenta({
    nome: 'metas_status',
    titulo: 'Metas da frota',
    descricao:
      'Resultado das metas por unidade, setor e mês, em % da meta (100 % = na meta): litros de combustível, manutenção em R$, custo por km e checklists em dia.',
    entrada: z.object({ ...periodoEntrada, ...areaEntrada }),
    artefato: 'report',
    escopos: ['painel:ler'],
    async executar(args, { usuario, agora }) {
      const periodo = resolverPeriodo(args, agora);
      const r = await metas.resultado(
        filtrosResultadoSchema.parse(recorte({ ...args, ...periodo })),
        usuario,
        agora,
      );
      const rows = r.linhas.map((l) => ({
        mes: l.mes,
        filial: l.filial,
        departamento: l.departamento ?? 'Sem setor',
        combustivel_pct: l.combustivel.pct,
        manutencao_pct: l.manutencao.pct,
        custo_km_pct: l.custoKm.pct,
        checklists_pct: l.checklists.emDiaPct,
        checklists_meta_pct: l.checklists.metaPct,
        gasto: centavos(l.combustivel.gasto + l.manutencao.realizado),
      }));
      const artefato: ArtefatoDe<'report'> = {
        kind: 'report',
        title: 'Metas por unidade e setor',
        period: { from: periodo.de, to: periodo.ate },
        columns: [
          { key: 'mes', label: 'Mês' },
          { key: 'filial', label: 'Unidade' },
          { key: 'departamento', label: 'Setor' },
          { key: 'combustivel_pct', label: 'Combustível (% da meta)', unit: 'percentual' },
          { key: 'manutencao_pct', label: 'Manutenção (% da meta)', unit: 'percentual' },
          { key: 'custo_km_pct', label: 'Custo/km (% da meta)', unit: 'percentual' },
          { key: 'checklists_pct', label: 'Checklists em dia (%)', unit: 'percentual' },
          { key: 'checklists_meta_pct', label: 'Meta de checklists (%)', unit: 'percentual' },
          { key: 'gasto', label: 'Gasto (combustível + manutenção)', unit: 'centavos' },
        ],
        rows: rows.slice(0, 500),
        total: rows.length,
        ...(r.simulado ? { simulado: true, note: 'Parte dos custos é simulada.' } : {}),
      };
      const acima = (k: 'combustivel_pct' | 'manutencao_pct') =>
        rows.filter((x) => x[k] !== null && x[k]! > 100);
      const piores = [...rows]
        .filter((x) => x.combustivel_pct !== null)
        .sort((a, b) => b.combustivel_pct! - a.combustivel_pct!)
        .slice(0, 3)
        .map((x) => `${x.filial}/${x.departamento} ${mesBr(x.mes)} ${pct(x.combustivel_pct)}`)
        .join('; ');
      const resumo = rows.length
        ? `${rows.length} linhas de unidade × setor × mês em ${periodoBr(periodo)}. ` +
          `${acima('combustivel_pct').length} acima da meta de combustível e ${acima('manutencao_pct').length} acima da de manutenção.` +
          (piores ? ` Maior uso da meta de combustível: ${piores}.` : '')
        : `Sem metas ou resultados em ${periodoBr(periodo)} na área desta pessoa.`;
      return { resumo, artefato };
    },
  });

  const ranking = ferramenta({
    nome: 'ranking_filiais',
    titulo: 'Ranking das unidades',
    descricao:
      'Todas as unidades (filiais) da melhor para a pior Nota da Frota no período, com gasto e excesso sobre a meta em R$. Só diretoria e gestão de frota.',
    entrada: z.object({
      ...periodoEntrada,
      empresaId: areaEntrada.empresaId,
      filialId: areaEntrada.filialId,
    }),
    artefato: 'report',
    escopos: ['painel:ler'],
    permite: podeVerDiretoria,
    async executar(args, { usuario, agora }) {
      const periodo = resolverPeriodo(args, agora);
      const r = await diretoria.ranking(
        filtrosDiretoriaSchema.parse(recorte({ ...args, ...periodo })),
        usuario,
        agora,
      );
      const rows = r.itens.map((i) => ({
        posicao: i.posicao,
        filial: i.filial,
        empresa: i.empresa,
        nota: i.nota,
        faixa: ROTULO_FAIXA[i.faixa] ?? i.faixa,
        gasto: centavos(i.gasto),
        excesso_meta: centavos(i.excessoMetaReais),
        filial_id: i.filialId,
      }));
      const artefato: ArtefatoDe<'report'> = {
        kind: 'report',
        title: 'Ranking das unidades pela Nota da Frota',
        period: { from: periodo.de, to: periodo.ate },
        columns: [
          { key: 'posicao', label: 'Posição', unit: 'quantidade' },
          { key: 'filial', label: 'Unidade' },
          { key: 'empresa', label: 'Empresa' },
          { key: 'nota', label: 'Nota', unit: 'pontos' },
          { key: 'faixa', label: 'Faixa' },
          { key: 'gasto', label: 'Gasto', unit: 'centavos' },
          { key: 'excesso_meta', label: 'Acima da meta', unit: 'centavos' },
        ],
        rows,
        total: rows.length,
      };
      const lista = (xs: typeof rows) =>
        xs.map((x) => `${x.posicao}º ${x.filial} (${numero(x.nota, 1)})`).join(', ');
      const resumo = rows.length
        ? `${rows.length} unidades em ${periodoBr(periodo)}. Melhores: ${lista(rows.slice(0, 3))}.` +
          (rows.length > 3 ? ` Piores: ${lista(rows.slice(-3).reverse())}.` : '') +
          (r.diferencaMelhorPior !== null
            ? ` Diferença entre a melhor e a pior: ${numero(r.diferencaMelhorPior, 1)} pontos.`
            : '')
        : `Sem nota calculada para as unidades em ${periodoBr(periodo)}.`;
      return { resumo, artefato };
    },
  });

  return [nota, metasStatus, ranking];
}
