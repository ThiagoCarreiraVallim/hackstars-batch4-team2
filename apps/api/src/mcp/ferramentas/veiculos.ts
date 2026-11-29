// Veículos: busca, ficha (km/dia, revisão, CRLV, condutores) e abastecimentos de um veículo.
import {
  ABASTECIMENTO_STATUS,
  CARTAO_STATUS,
  VEICULO_SITUACOES,
  centavos,
  centavosOuNull,
  normalizarPlaca,
  placaValida,
  type ArtefatoDe,
} from '@frota/domain';
import { z } from 'zod';
import { filtrosAbastecimentosSchema } from '../../abastecimentos/abastecimentos.schema';
import type { AbastecimentosService } from '../../abastecimentos/abastecimentos.service';
import { escopoDaSessao } from '../../auth/escopo';
import type { Autenticado } from '../../auth/usuario-atual';
import { filtrosGestaoSchema, type RevisaoResposta } from '../../veiculos/ficha.schema';
import type { FichaVeiculoService } from '../../veiculos/ficha.service';
import type { VeiculosService } from '../../veiculos/veiculos.service';
import {
  areaEntrada,
  diaBr,
  diaCuiaba,
  diaEntrada,
  ferramenta,
  numero,
  reais,
  type Ferramenta,
} from '../ferramenta';

const TOM_SITUACAO: Record<string, 'ok' | 'alerta' | 'critico' | 'neutro'> = {
  ativo: 'ok',
  manutencao: 'alerta',
  bloqueado: 'critico',
};

const ROTULO_CRLV: Record<string, string> = {
  em_dia: 'em dia',
  vence_em_breve: 'vence em breve',
  vencido: 'vencido',
  sem_documento: 'sem documento',
};

const ROTULO_CNH: Record<string, string> = {
  valida: 'válida',
  vence_30d: 'vence em 30 dias',
  vencida: 'vencida',
  sem_dado: 'sem dado',
};

/** Placa ou id do veículo (um dos dois). */
const alvoVeiculo = {
  placa: z.string().trim().min(7).max(8).optional().describe('Placa (ABC1D23 ou ABC-1234).'),
  veiculoId: z.uuid().optional().describe('Id do veículo (de buscar_veiculo).'),
};
const temAlvo = (v: { placa?: string; veiculoId?: string }) => Boolean(v.placa || v.veiculoId);
const msgAlvo = { message: 'Informe placa ou veiculo_id.', path: ['placa'] };

const revisaoTexto = (r: RevisaoResposta) =>
  r.dataEstimada
    ? `${diaBr(r.dataEstimada)} (faltam ${numero(r.faltaKm)} km, estimada)`
    : `faltam ${numero(r.faltaKm)} km`;

export function ferramentasVeiculos(deps: {
  veiculos: VeiculosService;
  ficha: FichaVeiculoService;
  abastecimentos: AbastecimentosService;
}): Ferramenta[] {
  const { veiculos, ficha, abastecimentos } = deps;

  /** Id do veículo dentro da área da pessoa (fora dela = 404, sem revelar que existe). */
  async function resolverVeiculo(
    alvo: { placa?: string; veiculoId?: string },
    usuario: Autenticado,
  ) {
    const escopo = escopoDaSessao(usuario);
    return alvo.veiculoId
      ? veiculos.detalhe(alvo.veiculoId, usuario, escopo)
      : veiculos.porPlaca(alvo.placa!, usuario, escopo);
  }

  const buscar = ferramenta({
    nome: 'buscar_veiculo',
    titulo: 'Buscar veículo',
    descricao:
      'Acha veículos por trecho da placa, marca ou modelo, ou lista os da área por situação (ex.: bloqueados) e cartão Prime. Devolve placa, modelo, unidade, próxima revisão e CRLV.',
    entrada: z.object({
      busca: z.string().trim().min(1).max(50).optional().describe('Placa, marca ou modelo.'),
      situacao: z.enum(VEICULO_SITUACOES).optional(),
      cartao: z.enum(CARTAO_STATUS).optional().describe('Situação do cartão Prime.'),
      ...areaEntrada,
    }),
    artefato: 'list',
    escopos: ['painel:ler', 'veiculos:ler'],
    async executar(args, { usuario, agora }) {
      const busca =
        args.busca && placaValida(args.busca) ? normalizarPlaca(args.busca) : args.busca;
      const lista = (
        await ficha.gestao(
          filtrosGestaoSchema.parse({
            empresaId: args.empresaId,
            filialId: args.filialId,
            departamentoId: args.departamentoId,
            situacao: args.situacao,
            busca,
          }),
          usuario,
          agora,
        )
      ).filter((v) => !args.cartao || v.cartaoStatus === args.cartao);
      const artefato: ArtefatoDe<'list'> = {
        kind: 'list',
        title: 'Veículos',
        items: lista.slice(0, 50).map((v) => ({
          id: v.id,
          title: v.placa,
          subtitle: `${v.marca} ${v.modelo} · ${v.filial.nome}${v.departamento ? ` · ${v.departamento.nome}` : ''}`,
          status: v.situacao,
          tone: TOM_SITUACAO[v.situacao] ?? 'neutro',
          fields: [
            { label: 'Cartão', value: v.cartaoStatus },
            { label: 'Km atual', value: v.kmAtual, unit: 'km' as const },
            { label: 'Próxima revisão', value: revisaoTexto(v.revisao) },
            { label: 'CRLV', value: ROTULO_CRLV[v.crlv.situacaoVencimento] ?? null },
            {
              label: 'Condutores',
              value: v.condutores.map((c) => c.nome).join(', ') || null,
            },
          ],
        })),
        total: lista.length,
      };
      const nomes = lista
        .slice(0, 12)
        .map((v) => `${v.placa} (${v.modelo}, ${v.situacao}, cartão ${v.cartaoStatus})`)
        .join('; ');
      const resumo = lista.length
        ? `${lista.length} veículo(s): ${nomes}${lista.length > 12 ? '; …' : ''}.`
        : 'Nenhum veículo encontrado na área desta pessoa.';
      return { resumo, artefato };
    },
  });

  const fichaVeiculo = ferramenta({
    nome: 'ficha_veiculo',
    titulo: 'Ficha do veículo',
    descricao:
      'Ficha de um veículo pela placa ou id: km atual, km no mês, km por dia, consumo, gasto de combustível no mês, próxima revisão, CRLV, cartão e condutores vinculados (telefone mascarado).',
    entrada: z.object(alvoVeiculo).refine(temAlvo, msgAlvo),
    artefato: 'list',
    escopos: ['painel:ler', 'veiculos:ler'],
    async executar(args, { usuario, agora }) {
      const v = await resolverVeiculo(args, usuario);
      const [f, condutores] = await Promise.all([
        ficha.ficha(v.id, usuario, agora),
        ficha.condutores(v.id, usuario, agora),
      ]);
      const crlv = f.crlv.vencimento
        ? `${ROTULO_CRLV[f.crlv.situacaoVencimento]} (vence ${diaBr(f.crlv.vencimento)})`
        : ROTULO_CRLV[f.crlv.situacaoVencimento]!;
      const artefato: ArtefatoDe<'list'> = {
        kind: 'list',
        title: `Ficha ${f.placa}`,
        subtitle: `${f.marca} ${f.modelo}${f.ano ? ` ${f.ano}` : ''} · ${f.filial.nome}`,
        items: [
          {
            id: f.id,
            title: f.placa,
            subtitle: `${f.marca} ${f.modelo}`,
            status: f.situacao,
            tone: TOM_SITUACAO[f.situacao] ?? 'neutro',
            fields: [
              { label: 'Km atual', value: f.kmAtual, unit: 'km' },
              { label: 'Km no mês', value: f.kmNoMes, unit: 'km' },
              { label: 'Km por dia', value: f.revisao.kmPorDia, unit: 'km' },
              { label: 'Consumo (90 dias)', value: f.consumoKmL, unit: 'km_por_litro' },
              {
                label: 'Combustível no mês',
                value: centavos(f.gastoCombustivelMes),
                unit: 'centavos',
              },
              { label: 'Abastecimentos no mês', value: f.abastecimentosMes, unit: 'quantidade' },
              { label: 'Próxima revisão', value: revisaoTexto(f.revisao) },
              { label: 'CRLV', value: crlv },
              {
                label: 'Cartão',
                value: f.cartaoMotivo ? `${f.cartaoStatus}: ${f.cartaoMotivo}` : f.cartaoStatus,
              },
            ],
          },
          ...condutores.map((c) => ({
            id: c.pessoaId,
            title: c.principal ? `${c.nome} (principal)` : c.nome,
            ...(c.cargo ? { subtitle: c.cargo } : {}),
            status: 'condutor',
            fields: [
              {
                label: 'CNH',
                value: c.cnhValidade
                  ? `${ROTULO_CNH[c.cnhSituacao]} até ${diaBr(c.cnhValidade)}`
                  : ROTULO_CNH[c.cnhSituacao]!,
              },
              { label: 'Telefone', value: c.telefones.join(', ') || null },
              {
                label: 'Checklists (90 dias)',
                value: c.checklists90d,
                unit: 'quantidade' as const,
              },
            ],
          })),
        ],
      };
      const resumo =
        `${f.placa} (${f.marca} ${f.modelo}, ${f.filial.nome}): ${f.situacao}, cartão ${f.cartaoStatus}. ` +
        `Km ${numero(f.kmAtual)}` +
        (f.revisao.kmPorDia !== null ? `, ${numero(f.revisao.kmPorDia, 1)} km/dia` : '') +
        (f.consumoKmL !== null ? `, ${numero(f.consumoKmL, 1)} km/l` : '') +
        `. Combustível no mês: ${reais(centavos(f.gastoCombustivelMes))} em ${f.abastecimentosMes} abastecimentos. ` +
        `Próxima revisão: ${revisaoTexto(f.revisao)}. CRLV ${crlv}. ` +
        (condutores.length
          ? `Condutores: ${condutores.map((c) => c.nome).join(', ')}.`
          : 'Sem condutor vinculado.');
      return { resumo, artefato };
    },
  });

  const abastecimentosVeiculo = ferramenta({
    nome: 'abastecimentos_veiculo',
    titulo: 'Abastecimentos do veículo',
    descricao:
      'Abastecimentos (transações do Prime) de um veículo pela placa ou id, do mais novo para o mais antigo: posto, cidade, litros, valor, preço do litro, km e se foi recusado. Sem datas, os últimos 30 dias.',
    entrada: z
      .object({
        ...alvoVeiculo,
        desde: diaEntrada.optional(),
        ate: diaEntrada.optional(),
        status: z.enum(ABASTECIMENTO_STATUS).optional(),
        limite: z.number().int().min(1).max(100).default(30),
      })
      .refine(temAlvo, msgAlvo),
    artefato: 'report',
    escopos: ['painel:ler', 'veiculos:ler', 'abastecimentos:ler'],
    async executar(args, { usuario, agora }) {
      const v = await resolverVeiculo(args, usuario);
      const ate = args.ate ?? diaCuiaba(agora);
      const desde =
        args.desde ?? diaCuiaba(new Date(new Date(`${ate}T12:00:00-04:00`).getTime() - 29 * 864e5));
      const lista = await abastecimentos.listar(
        filtrosAbastecimentosSchema.parse({
          veiculoId: v.id,
          desde,
          ate,
          status: args.status,
          limite: args.limite,
        }),
        escopoDaSessao(usuario),
      );
      const rows = lista.map((a) => ({
        data: diaCuiaba(a.ocorridoEm),
        posto: a.posto,
        cidade: a.cidade,
        combustivel: a.produtoPrime ?? a.combustivel,
        litros: a.litros,
        valor: centavos(a.valor),
        preco_litro: centavosOuNull(a.precoLitro),
        km: a.km,
        status: a.status,
        motivo: a.motivoRecusa,
      }));
      const aprovados = rows.filter((r) => r.status === 'aprovado');
      const litros = Math.round(aprovados.reduce((s, r) => s + r.litros, 0) * 100) / 100;
      const valor = aprovados.reduce((s, r) => s + r.valor, 0);
      const artefato: ArtefatoDe<'report'> = {
        kind: 'report',
        title: `Abastecimentos ${v.placa}`,
        period: { from: desde, to: ate },
        columns: [
          { key: 'data', label: 'Data' },
          { key: 'posto', label: 'Posto' },
          { key: 'cidade', label: 'Cidade' },
          { key: 'combustivel', label: 'Combustível' },
          { key: 'litros', label: 'Litros', unit: 'litros' },
          { key: 'valor', label: 'Valor', unit: 'centavos' },
          { key: 'preco_litro', label: 'Preço do litro', unit: 'centavos_por_litro' },
          { key: 'km', label: 'Km', unit: 'km' },
          { key: 'status', label: 'Situação' },
          { key: 'motivo', label: 'Motivo da recusa' },
        ],
        rows,
        totals: { data: 'Total aprovado', litros, valor },
        total: rows.length,
      };
      const recusados = rows.length - aprovados.length;
      const resumo = rows.length
        ? `${rows.length} abastecimento(s) de ${v.placa} de ${diaBr(desde)} a ${diaBr(ate)}: ` +
          `${numero(litros, 1)} L e ${reais(valor)} aprovados` +
          (recusados ? `; ${recusados} recusado(s)` : '') +
          `. Último: ${diaBr(rows[0]!.data)} em ${rows[0]!.posto}${rows[0]!.cidade ? ` (${rows[0]!.cidade})` : ''}.`
        : `Nenhum abastecimento de ${v.placa} de ${diaBr(desde)} a ${diaBr(ate)}.`;
      return { resumo, artefato };
    },
  });

  return [buscar, fichaVeiculo, abastecimentosVeiculo];
}
