// Preços da rede (F11), conciliação de km (F09) e fechamento do mês (F12).
import { can } from '@frota/auth';
import { PRODUTOS_POSTO, centavos, type ArtefatoDe } from '@frota/domain';
import { z } from 'zod';
import type { Autenticado } from '../../auth/usuario-atual';
import { filtrosConciliacaoSchema } from '../../conciliacao/conciliacao.schema';
import type { ConciliacaoService } from '../../conciliacao/conciliacao.service';
import { filtrosFechamentoSchema } from '../../fechamentos/fechamentos.schema';
import type { FechamentosService } from '../../fechamentos/fechamentos.service';
import { filtrosPrecosRedeSchema } from '../../postos/postos.schema';
import type { PostosService } from '../../postos/postos.service';
import {
  areaEntrada,
  ferramenta,
  mesBr,
  mesEntrada,
  numero,
  reais,
  type Ferramenta,
} from '../ferramenta';

const ROTULO_SITUACAO_FECHAMENTO: Record<string, string> = {
  coletando: 'coletando',
  em_revisao: 'em revisão',
  pronto: 'pronto',
  assinado: 'assinado',
  enviado: 'enviado',
};

const ROTULO_CONCILIACAO: Record<string, string> = {
  ok: 'ok',
  divergente: 'divergente',
  dados_insuficientes: 'dados insuficientes',
};

/** Fechamento: quem gera ou quem aprova o pacote mensal. */
export function podeVerFechamento(u: Autenticado): boolean {
  const quem = { scopes: u.escopos, roles: u.papeis };
  return can(quem, 'fechamento:gerar') || can(quem, 'fechamento:aprovar');
}

export function ferramentasFinanceiro(deps: {
  postos: PostosService;
  conciliacao: ConciliacaoService;
  fechamentos: FechamentosService;
}): Ferramenta[] {
  const { postos, conciliacao, fechamentos } = deps;

  const precos = ferramenta({
    nome: 'precos_rede',
    titulo: 'Preços da rede',
    descricao:
      'Preço do litro nos postos da rede do Prime por cidade e combustível: menor, média, maior e o posto mais barato, com o dia da coleta. São preços da rede, iguais para todas as áreas.',
    entrada: z.object({
      cidade: z.string().trim().min(1).max(80).optional().describe('Trecho do nome da cidade.'),
      produto: z.enum(PRODUTOS_POSTO).optional(),
    }),
    artefato: 'report',
    escopos: ['painel:ler', 'abastecimentos:ler'],
    async executar(args) {
      const lista = await postos.precosRede(filtrosPrecosRedeSchema.parse(args));
      const rows = lista.map((p) => ({
        cidade: p.cidade ? `${p.cidade}${p.uf ? `/${p.uf}` : ''}` : 'Sem cidade',
        produto: p.produto,
        postos: p.postos,
        menor: centavos(p.menorPreco),
        media: centavos(p.mediaPreco),
        maior: centavos(p.maiorPreco),
        mais_barato: p.maisBarato.nome,
        coletado_em: p.coletadoEm,
      }));
      const artefato: ArtefatoDe<'report'> = {
        kind: 'report',
        title: 'Preços da rede',
        columns: [
          { key: 'cidade', label: 'Cidade' },
          { key: 'produto', label: 'Combustível' },
          { key: 'postos', label: 'Postos', unit: 'quantidade' },
          { key: 'menor', label: 'Menor', unit: 'centavos_por_litro' },
          { key: 'media', label: 'Média', unit: 'centavos_por_litro' },
          { key: 'maior', label: 'Maior', unit: 'centavos_por_litro' },
          { key: 'mais_barato', label: 'Posto mais barato' },
          { key: 'coletado_em', label: 'Coleta' },
        ],
        rows: rows.slice(0, 300),
        total: rows.length,
      };
      const linhas = rows
        .slice(0, 6)
        .map(
          (r) =>
            `${r.cidade} ${r.produto}: menor ${reais(r.menor)} (${r.mais_barato}), média ${reais(r.media)}`,
        )
        .join('; ');
      const resumo = rows.length
        ? `${rows.length} combinações de cidade e combustível. ${linhas}${rows.length > 6 ? '; …' : ''}.`
        : 'Sem preços da rede para esse filtro.';
      return { resumo, artefato };
    },
  });

  const conciliacaoKm = ferramenta({
    nome: 'conciliacao_km',
    titulo: 'Conciliação de km',
    descricao:
      'Km do mês por veículo em três fontes (hodômetro dos abastecimentos, rastreador e OS faturadas) e o desvio entre elas. Por padrão só os divergentes ainda não aprovados.',
    entrada: z.object({
      mes: mesEntrada.optional().describe('Mês (AAAA-MM). Sem ele: o mês atual.'),
      filialId: areaEntrada.filialId,
      departamentoId: areaEntrada.departamentoId,
      toleranciaPct: z.number().min(1).max(100).optional().describe('Desvio aceito, em %.'),
      somenteDivergentes: z.boolean().default(true),
    }),
    artefato: 'report',
    escopos: ['painel:ler'],
    async executar(args, { usuario, agora }) {
      const r = await conciliacao.listar(
        filtrosConciliacaoSchema.parse({
          mes: args.mes,
          filialId: args.filialId,
          departamentoId: args.departamentoId,
          toleranciaPct: args.toleranciaPct,
        }),
        usuario,
        agora,
      );
      const linhas = args.somenteDivergentes
        ? r.linhas.filter((l) => l.status === 'divergente' && !l.aprovacao)
        : r.linhas;
      const rows = linhas.map((l) => ({
        placa: l.placa,
        filial: l.filial,
        km_abastecido: l.kmAbastecido,
        km_rastreado: l.kmRastreado,
        km_faturado: l.kmFaturado,
        maior_desvio_pct: l.maiorDesvioPct,
        status: ROTULO_CONCILIACAO[l.status] ?? l.status,
        aprovado: !!l.aprovacao,
        veiculo_id: l.veiculoId,
      }));
      const { resumo: s } = r;
      const artefato: ArtefatoDe<'report'> = {
        kind: 'report',
        title: `Conciliação de km ${mesBr(r.mes)}`,
        subtitle: `${s.veiculosComDados} veículos com dados · ${s.veiculosComDesvio} com desvio · ${s.aprovados} aprovados · tolerância ${numero(r.toleranciaPct)} %`,
        period: { from: r.mes, to: r.mes },
        columns: [
          { key: 'placa', label: 'Placa' },
          { key: 'filial', label: 'Unidade' },
          { key: 'km_abastecido', label: 'Km abastecimentos', unit: 'km' },
          { key: 'km_rastreado', label: 'Km rastreador', unit: 'km' },
          { key: 'km_faturado', label: 'Km faturado', unit: 'km' },
          { key: 'maior_desvio_pct', label: 'Maior desvio (%)', unit: 'percentual' },
          { key: 'status', label: 'Situação' },
          { key: 'aprovado', label: 'Aprovado' },
        ],
        rows: rows.slice(0, 500),
        totals: { placa: 'Total', km_rastreado: s.kmRastreado, km_faturado: s.kmFaturado },
        total: rows.length,
      };
      const piores = [...rows]
        .filter((x) => x.maior_desvio_pct !== null)
        .sort((a, b) => b.maior_desvio_pct! - a.maior_desvio_pct!)
        .slice(0, 5)
        .map((x) => `${x.placa} ${numero(x.maior_desvio_pct!, 1)} %`)
        .join(', ');
      const resumo =
        `Conciliação de ${mesBr(r.mes)}: ${s.veiculosComDados} veículos com dados, ${s.veiculosComDesvio} com desvio acima de ${numero(r.toleranciaPct)} % sem aprovação, ${s.aprovados} aprovados. ` +
        `Km rastreado ${numero(s.kmRastreado)}, faturado ${numero(s.kmFaturado)}, sem OS ${numero(s.kmSemOs)}.` +
        (piores ? ` Maiores desvios: ${piores}.` : '');
      return { resumo, artefato };
    },
  });

  const fechamento = ferramenta({
    nome: 'fechamento_mes',
    titulo: 'Fechamento do mês',
    descricao:
      'Fechamento mensal por unidade: situação (coletando, em revisão, pronto, assinado, enviado), totais do Prime, faturas e notas, e pendências. Sem mês, o mês anterior.',
    entrada: z.object({
      mes: mesEntrada.optional().describe('Mês (AAAA-MM). Sem ele: o mês anterior.'),
    }),
    artefato: 'report',
    escopos: ['painel:ler'],
    permite: podeVerFechamento,
    async executar(args, { usuario, agora }) {
      const r = await fechamentos.listar(filtrosFechamentoSchema.parse(args), usuario, agora);
      const rows = r.filiais.map((f) => ({
        filial: f.nome,
        empresa: f.empresa,
        situacao: ROTULO_SITUACAO_FECHAMENTO[f.situacao] ?? f.situacao,
        total_prime: centavos(f.totalPrime),
        total_faturas: centavos(f.totalFaturas),
        total_notas: centavos(f.totalNotas),
        total: centavos(f.total),
        pendencias: f.pendencias.length,
        filial_id: f.filialId,
      }));
      const soma = (k: 'total_prime' | 'total_faturas' | 'total_notas' | 'total' | 'pendencias') =>
        rows.reduce((s, x) => s + x[k], 0);
      const porSituacao = Object.entries(r.resumo.porSituacao)
        .filter(([, n]) => n > 0)
        .map(([s, n]) => `${n} ${ROTULO_SITUACAO_FECHAMENTO[s] ?? s}`)
        .join(' · ');
      const artefato: ArtefatoDe<'report'> = {
        kind: 'report',
        title: `Fechamento ${mesBr(r.mes)}`,
        subtitle: porSituacao || 'Nenhuma unidade',
        period: { from: r.mes, to: r.mes },
        columns: [
          { key: 'filial', label: 'Unidade' },
          { key: 'empresa', label: 'Empresa' },
          { key: 'situacao', label: 'Situação' },
          { key: 'total_prime', label: 'Prime', unit: 'centavos' },
          { key: 'total_faturas', label: 'Faturas', unit: 'centavos' },
          { key: 'total_notas', label: 'Notas', unit: 'centavos' },
          { key: 'total', label: 'Total', unit: 'centavos' },
          { key: 'pendencias', label: 'Pendências', unit: 'quantidade' },
        ],
        rows,
        totals: {
          filial: 'Total',
          total_prime: soma('total_prime'),
          total_faturas: soma('total_faturas'),
          total_notas: soma('total_notas'),
          total: soma('total'),
          pendencias: soma('pendencias'),
        },
        total: rows.length,
      };
      const comPendencia = rows
        .filter((x) => x.pendencias > 0)
        .slice(0, 5)
        .map((x) => `${x.filial} (${x.pendencias})`)
        .join(', ');
      const resumo =
        `Fechamento de ${mesBr(r.mes)}: ${rows.length} unidades (${porSituacao || 'nenhuma'}), total ${reais(soma('total'))}, ${soma('pendencias')} pendências.` +
        (comPendencia ? ` Com pendência: ${comPendencia}.` : '');
      return { resumo, artefato };
    },
  });

  return [precos, conciliacaoKm, fechamento];
}
