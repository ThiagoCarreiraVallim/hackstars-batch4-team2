// Relatórios (XLSX/PDF) e gráficos (PNG) para o agente mandar como arquivo (#102). Os dois só
// leem dados: rodam as mesmas ferramentas de leitura do catálogo (ou o mesmo service) com a
// sessão de quem pergunta, então o escopo C4 vale igual. O arquivo vai para o storage em
// `relatorios/<usuario>/` e volta como artefato `file` com link de 15 minutos.
import { can } from '@frota/auth';
import {
  ABASTECIMENTO_STATUS,
  VEICULO_SITUACOES,
  centavos,
  centavosOuNull,
  normalizarPlaca,
  placaValida,
  type Artefato,
  type ArtefatoDe,
} from '@frota/domain';
import { ForbiddenException } from '@nestjs/common';
import { z } from 'zod';
import { filtrosAbastecimentosSchema } from '../../abastecimentos/abastecimentos.schema';
import type { ArquivosTemporariosService } from '../../armazenamento/arquivos-temporarios';
import { escopoDaSessao } from '../../auth/escopo';
import { atorId, type Autenticado } from '../../auth/usuario-atual';
import type { AuditoriaService } from '../../core/auditoria.service';
import { filtrosGestaoSchema } from '../../veiculos/ficha.schema';
import { gerarPng, type ArtefatoGrafico } from '../arquivos/grafico';
import { FONTE_DADOS } from '../arquivos/marca';
import { gerarPdf } from '../arquivos/pdf';
import {
  formatarValor,
  periodoTexto,
  protegerRelatorio,
  semCpf,
  tabelaDeArtefato,
  type Relatorio,
} from '../arquivos/tabela';
import { gerarXlsx } from '../arquivos/xlsx';
import {
  areaEntrada,
  diaCuiaba,
  ferramenta,
  mesEntrada,
  numero,
  periodoBr,
  podeUsar,
  resolverPeriodo,
  type ContextoFerramenta,
  type Ferramenta,
} from '../ferramenta';
import type { ServicosFerramentas } from './catalogo';

export const TIPOS_RELATORIO = [
  'gastos',
  'bloqueios',
  'economia',
  'checklists',
  'chamados',
  'veiculos',
  'abastecimentos',
] as const;
export type TipoRelatorio = (typeof TIPOS_RELATORIO)[number];

export const FORMATOS_RELATORIO = ['xlsx', 'pdf'] as const;
type FormatoRelatorio = (typeof FORMATOS_RELATORIO)[number];

const MIMETYPE: Record<FormatoRelatorio | 'png', string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
  png: 'image/png',
};

/** Ferramenta de leitura de cada tipo (a permissão do relatório é a dela). */
export const LEITURA_DO_TIPO: Record<TipoRelatorio, string> = {
  gastos: 'gastos_por_periodo',
  bloqueios: 'bloqueios_por_periodo',
  economia: 'economia_combustivel',
  checklists: 'checklists_semana',
  chamados: 'chamados_resumo',
  veiculos: 'buscar_veiculo',
  abastecimentos: 'abastecimentos_veiculo',
};

const TITULO_TIPO: Record<TipoRelatorio, string> = {
  gastos: 'Relatório de gastos',
  bloqueios: 'Relatório de bloqueios de abastecimento',
  economia: 'Relatório de economia de combustível',
  checklists: 'Relatório do checklist semanal',
  chamados: 'Relatório de chamados',
  veiculos: 'Relatório de veículos',
  abastecimentos: 'Relatório de abastecimentos',
};

/** Filtros aceitos (cada tipo usa os seus; os outros são ignorados). */
const filtrosEntrada = z
  .object({
    de: mesEntrada.optional().describe('Primeiro mês (AAAA-MM).'),
    ate: mesEntrada.optional().describe('Último mês (AAAA-MM), incluído. Sem ele: o mês atual.'),
    ...areaEntrada,
    agrupar: z
      .string()
      .optional()
      .describe(
        'gastos: mes, empresa, filial, departamento ou combustivel; bloqueios: regra, mes, filial, departamento ou veiculo.',
      ),
    categoria: z.string().optional().describe('gastos: combustivel, manutencao ou locacao.'),
    combustivel: z.string().optional().describe('gastos e abastecimentos: ex. diesel.'),
    status: z
      .string()
      .optional()
      .describe('checklists: situação do checklist; abastecimentos: aprovado ou recusado.'),
    situacao: z.enum(VEICULO_SITUACOES).optional().describe('veiculos: situação do veículo.'),
    busca: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .optional()
      .describe('veiculos: placa, marca ou modelo.'),
    placa: z.string().trim().min(7).max(8).optional().describe('abastecimentos: um veículo só.'),
    incluirResolvidos: z.boolean().optional().describe('chamados: conta resolvidos e cancelados.'),
  })
  .default({});
type Filtros = z.output<typeof filtrosEntrada>;

export interface DepsArquivos {
  /** Ferramentas de leitura do catálogo (as mesmas do tools/list). */
  leitura: Ferramenta[];
  servicos: Pick<ServicosFerramentas, 'indicadores' | 'ficha' | 'veiculos' | 'abastecimentos'>;
  arquivos: Pick<ArquivosTemporariosService, 'publicar'>;
  auditoria: Pick<AuditoriaService, 'registrar'>;
}

const podeVerPessoais = (u: Autenticado) =>
  can({ scopes: u.escopos, roles: u.papeis }, 'dados_pessoais:ler');

const ROTULO_ABASTECIMENTO: Record<string, string> = { aprovado: 'aprovado', recusado: 'recusado' };

/** Primeiro e último dia (AAAA-MM-DD) de um período de meses. */
export function diasDoPeriodo(p: { de: string; ate: string }) {
  const [a, m] = p.ate.split('-').map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${p.de}-01`, ate: `${p.ate}-${String(ultimo).padStart(2, '0')}` };
}

/** Nome do arquivo: só ASCII, sem espaço (ex.: relatorio-gastos-2026-10.xlsx). */
export function nomeArquivo(base: string, periodo: string, extensao: string) {
  const slug = (t: string) =>
    t
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  return `${[slug(base), slug(periodo)].filter(Boolean).join('-').slice(0, 120)}.${extensao}`;
}

export function ferramentasArquivos(deps: DepsArquivos): Ferramenta[] {
  const { leitura, servicos, arquivos, auditoria } = deps;
  const porNome = (nome: string) => leitura.find((f) => f.nome === nome);

  /** Recorte em pt-BR a partir dos ids (só os nomes que a pessoa vê). */
  async function recorte(f: Filtros, usuario: Autenticado): Promise<string> {
    const o = await servicos.indicadores.opcoes(usuario);
    const nome = (lista: { id: string; nome: string }[], id: string) =>
      lista.find((x) => x.id === id)?.nome ?? 'fora da sua área';
    const partes = [
      ...(f.empresaId ? [`Empresa ${nome(o.empresas, f.empresaId)}`] : []),
      ...(f.filialId ? [`Unidade ${nome(o.filiais, f.filialId)}`] : []),
      ...(f.departamentoId ? [`Setor ${nome(o.departamentos, f.departamentoId)}`] : []),
    ];
    if (partes.length) return partes.join(' · ');
    if (escopoDaSessao(usuario).filialIds === undefined) return 'Toda a frota';
    const filiais = o.filiais.map((x) => x.nome);
    if (!filiais.length) return 'Sua área (nenhuma unidade)';
    const mais = filiais.length > 3 ? ` e mais ${filiais.length - 3}` : '';
    return `Sua área: ${filiais.slice(0, 3).join(', ')}${mais}`;
  }

  /** Roda a ferramenta de leitura com a sessão da pessoa (fora do perfil = 403). */
  async function ler(nome: string, args: unknown, ctx: ContextoFerramenta) {
    const f = porNome(nome);
    if (!f || !podeUsar(f, ctx.usuario)) {
      throw new ForbiddenException('Esta pessoa não tem acesso a este tipo de relatório.');
    }
    return { f, ...(await f.executar(f.entrada.parse(args ?? {}), ctx)) };
  }

  async function veiculosArtefato(f: Filtros, ctx: ContextoFerramenta) {
    const busca = f.busca && placaValida(f.busca) ? normalizarPlaca(f.busca) : f.busca;
    const lista = await servicos.ficha.gestao(
      filtrosGestaoSchema.parse({
        empresaId: f.empresaId,
        filialId: f.filialId,
        departamentoId: f.departamentoId,
        situacao: f.situacao,
        busca,
      }),
      ctx.usuario,
      ctx.agora,
    );
    const artefato: ArtefatoDe<'report'> = {
      kind: 'report',
      title: 'Veículos',
      columns: [
        { key: 'placa', label: 'Placa' },
        { key: 'veiculo', label: 'Marca e modelo' },
        { key: 'unidade', label: 'Unidade' },
        { key: 'setor', label: 'Setor' },
        { key: 'situacao', label: 'Situação' },
        { key: 'cartao', label: 'Cartão Prime' },
        { key: 'km', label: 'Km atual', unit: 'km' },
        { key: 'revisao_km', label: 'Faltam p/ revisão', unit: 'km' },
        { key: 'crlv', label: 'CRLV' },
        { key: 'condutores', label: 'Condutores' },
      ],
      rows: lista.slice(0, 1000).map((v) => ({
        placa: v.placa,
        veiculo: `${v.marca} ${v.modelo}`,
        unidade: v.filial.nome,
        setor: v.departamento?.nome ?? null,
        situacao: v.situacao,
        cartao: v.cartaoStatus,
        km: v.kmAtual,
        revisao_km: v.revisao.faltaKm,
        crlv: v.crlv.situacaoVencimento.replace(/_/g, ' '),
        condutores: v.condutores.map((c) => c.nome).join(', ') || null,
      })),
      total: lista.length,
    };
    const porSituacao = VEICULO_SITUACOES.map(
      (s) => [s, lista.filter((v) => v.situacao === s).length] as const,
    ).filter(([, n]) => n > 0);
    const resumo = lista.length
      ? `${lista.length} veículo(s): ${porSituacao.map(([s, n]) => `${s} ${n}`).join(', ')}.`
      : 'Nenhum veículo encontrado na área desta pessoa.';
    return { resumo, artefato };
  }

  async function abastecimentosArtefato(f: Filtros, ctx: ContextoFerramenta) {
    const periodo = resolverPeriodo(f, ctx.agora);
    const dias = diasDoPeriodo(periodo);
    let veiculoId: string | undefined;
    if (f.placa) {
      const v = await servicos.veiculos.porPlaca(f.placa, ctx.usuario, escopoDaSessao(ctx.usuario));
      veiculoId = v.id;
    }
    const status = ABASTECIMENTO_STATUS.find((s) => s === f.status);
    const lista = await servicos.abastecimentos.listar(
      filtrosAbastecimentosSchema.parse({
        veiculoId,
        filialId: f.filialId,
        empresaId: f.empresaId,
        combustivel: f.combustivel,
        status,
        desde: dias.desde,
        ate: dias.ate,
        limite: 1000,
      }),
      escopoDaSessao(ctx.usuario),
    );
    const rows = lista.map((a) => ({
      data: diaCuiaba(a.ocorridoEm),
      placa: a.placa,
      condutor: a.condutor,
      posto: a.posto,
      cidade: a.cidade,
      combustivel: a.produtoPrime ?? a.combustivel,
      litros: a.litros,
      valor: centavos(a.valor),
      preco_litro: centavosOuNull(a.precoLitro),
      km: a.km,
      status: ROTULO_ABASTECIMENTO[a.status] ?? a.status,
      motivo: a.motivoRecusa,
    }));
    const aprovados = lista.filter((a) => a.status === 'aprovado');
    const litros = Math.round(aprovados.reduce((s, a) => s + a.litros, 0) * 100) / 100;
    const valor = aprovados.reduce((s, a) => s + centavos(a.valor), 0);
    const artefato: ArtefatoDe<'report'> = {
      kind: 'report',
      title: 'Abastecimentos',
      period: { from: periodo.de, to: periodo.ate },
      columns: [
        { key: 'data', label: 'Data' },
        { key: 'placa', label: 'Placa' },
        { key: 'condutor', label: 'Condutor' },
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
      ...(rows.length >= 1000 ? { note: 'Só os 1000 abastecimentos mais recentes.' } : {}),
    };
    const recusados = lista.length - aprovados.length;
    const resumo = lista.length
      ? `${lista.length} abastecimento(s) em ${periodoBr(periodo)}: ${numero(litros, 1)} L e ` +
        `${formatarValor(valor, 'centavos')} aprovados${recusados ? `; ${recusados} recusado(s)` : ''}.`
      : `Nenhum abastecimento em ${periodoBr(periodo)} com esses filtros.`;
    return { resumo, artefato };
  }

  /** Artefato do tipo pedido, sempre com a sessão de quem pergunta. */
  async function dados(
    tipo: TipoRelatorio,
    f: Filtros,
    ctx: ContextoFerramenta,
  ): Promise<{ resumo: string; artefato: Artefato }> {
    const permissao = porNome(LEITURA_DO_TIPO[tipo]);
    if (!permissao || !podeUsar(permissao, ctx.usuario)) {
      throw new ForbiddenException('Esta pessoa não tem acesso a este tipo de relatório.');
    }
    switch (tipo) {
      case 'veiculos':
        return veiculosArtefato(f, ctx);
      case 'abastecimentos':
        return abastecimentosArtefato(f, ctx);
      default:
        return ler(LEITURA_DO_TIPO[tipo], f, ctx);
    }
  }

  async function auditar(
    usuario: Autenticado,
    chave: string,
    dadosAuditoria: Record<string, unknown>,
  ) {
    await auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'relatorio.gerado',
      entidade: 'relatorio',
      entidadeId: chave,
      dados: { ...dadosAuditoria, delegado: usuario.delegado === true },
    });
  }

  const gerarRelatorio = ferramenta({
    nome: 'gerar_relatorio',
    titulo: 'Gerar relatório (planilha ou PDF)',
    descricao:
      'Gera um arquivo para a pessoa baixar: planilha (xlsx) com abas de dados e resumo, ou PDF de uma página com KPIs e tabela. Use quando pedirem relatório, planilha, Excel ou PDF. O arquivo vai junto da resposta.',
    entrada: z.object({
      tipo: z.enum(TIPOS_RELATORIO).describe('Assunto do relatório.'),
      formato: z.enum(FORMATOS_RELATORIO).default('xlsx').describe('planilha = xlsx; PDF = pdf.'),
      filtros: filtrosEntrada.describe('Período, área e filtros do assunto.'),
    }),
    artefato: 'file',
    escopos: ['painel:ler'],
    async executar(args, ctx) {
      const { usuario, agora } = ctx;
      const base = await dados(args.tipo, args.filtros, ctx);
      const { tabela, kpis } = tabelaDeArtefato(base.artefato);
      const bruto: Relatorio = {
        titulo: TITULO_TIPO[args.tipo],
        subtitulo: base.artefato.title !== TITULO_TIPO[args.tipo] ? base.artefato.title : undefined,
        periodo: base.artefato.period,
        recorte: await recorte(args.filtros, usuario),
        geradoEm: agora,
        fonte: FONTE_DADOS,
        simulado: base.artefato.simulado,
        nota: base.artefato.note,
        kpis,
        tabela,
      };
      const relatorio = protegerRelatorio(bruto, podeVerPessoais(usuario));
      const conteudo =
        args.formato === 'xlsx' ? await gerarXlsx(relatorio) : await gerarPdf(relatorio);
      const periodo = relatorio.periodo
        ? relatorio.periodo.from === relatorio.periodo.to
          ? relatorio.periodo.from
          : `${relatorio.periodo.from}-a-${relatorio.periodo.to}`
        : diaCuiaba(agora);
      const nome = nomeArquivo(`relatorio-${args.tipo}`, periodo, args.formato);
      const arquivo = await arquivos.publicar(
        {
          dono: usuario.usuarioId ?? atorId(usuario),
          conteudo,
          mimetype: MIMETYPE[args.formato],
          nome,
        },
        agora,
      );
      await auditar(usuario, arquivo.chave, {
        tipo: args.tipo,
        formato: args.formato,
        filtros: args.filtros,
        linhas: tabela.linhas.length,
        tamanho: arquivo.tamanho,
      });
      const artefato: ArtefatoDe<'file'> = {
        kind: 'file',
        title: `${relatorio.titulo} (${args.formato.toUpperCase()})`,
        subtitle: relatorio.recorte,
        ...(relatorio.periodo ? { period: relatorio.periodo } : {}),
        ...(relatorio.simulado ? { simulado: true } : {}),
        note: 'Link válido por 15 minutos.',
        url: arquivo.url,
        name: arquivo.nome,
        mimetype: arquivo.mimetype,
        size: arquivo.tamanho,
        expires: arquivo.expira.toISOString(),
      };
      const quando = periodoTexto(relatorio.periodo);
      const resumo =
        `Arquivo ${arquivo.nome} pronto (${tabela.linhas.length} linhas` +
        `${quando ? `, ${quando}` : ''}, ${relatorio.recorte}); ele vai junto da sua resposta. ` +
        base.resumo;
      return { resumo, artefato };
    },
  });

  const graficaveis = leitura
    .filter((f) => f.artefato === 'bars' || f.artefato === 'series')
    .map((f) => f.nome);

  const gerarGrafico = ferramenta({
    nome: 'gerar_grafico',
    titulo: 'Gerar gráfico (imagem)',
    descricao:
      'Gera uma imagem PNG de um gráfico de barras ou linhas a partir de uma consulta (mesmos argumentos dela). Use quando pedirem gráfico ou imagem. A imagem vai junto da resposta.',
    entrada: z.object({
      ferramenta: z
        .enum(graficaveis.length ? (graficaveis as [string, ...string[]]) : ['gastos_por_periodo'])
        .describe('A consulta que dá os números do gráfico.'),
      argumentos: z
        .record(z.string(), z.unknown())
        .default({})
        .describe('Os mesmos argumentos da consulta (ex.: de, ate, agrupar, filial_id).'),
      titulo: z.string().trim().min(3).max(120).optional().describe('Título do gráfico.'),
    }),
    artefato: 'file',
    escopos: ['painel:ler'],
    async executar(args, ctx) {
      const { usuario, agora } = ctx;
      const base = await ler(args.ferramenta, args.argumentos, ctx);
      const a = base.artefato;
      if (a.kind !== 'bars' && a.kind !== 'series') {
        throw new ForbiddenException('Esta consulta não vira gráfico.');
      }
      const pessoais = podeVerPessoais(usuario);
      const limpo = (t: string) => (pessoais ? t : semCpf(t));
      const grafico: ArtefatoGrafico =
        a.kind === 'bars'
          ? {
              ...a,
              title: limpo(args.titulo ?? a.title),
              bars: a.bars.map((b) => ({ ...b, label: limpo(b.label) })),
            }
          : { ...a, title: limpo(args.titulo ?? a.title) };
      const area = await recorte(
        {
          empresaId: args.argumentos.empresaId as string | undefined,
          filialId: args.argumentos.filialId as string | undefined,
          departamentoId: args.argumentos.departamentoId as string | undefined,
        },
        usuario,
      );
      const conteudo = gerarPng(grafico, { recorte: area, geradoEm: agora, fonte: FONTE_DADOS });
      const periodo = a.period
        ? a.period.from === a.period.to
          ? a.period.from
          : `${a.period.from}-a-${a.period.to}`
        : diaCuiaba(agora);
      const nome = nomeArquivo(`grafico-${grafico.title}`, periodo, 'png');
      const arquivo = await arquivos.publicar(
        { dono: usuario.usuarioId ?? atorId(usuario), conteudo, mimetype: MIMETYPE.png, nome },
        agora,
      );
      await auditar(usuario, arquivo.chave, {
        tipo: 'grafico',
        formato: 'png',
        ferramenta: args.ferramenta,
        filtros: args.argumentos,
        tamanho: arquivo.tamanho,
      });
      const quando = periodoTexto(a.period);
      const artefato: ArtefatoDe<'file'> = {
        kind: 'file',
        title: grafico.title,
        subtitle: [quando, area].filter(Boolean).join(' · '),
        ...(a.period ? { period: a.period } : {}),
        ...(a.simulado ? { simulado: true } : {}),
        note: 'Link válido por 15 minutos.',
        url: arquivo.url,
        name: arquivo.nome,
        mimetype: MIMETYPE.png,
        size: arquivo.tamanho,
        expires: arquivo.expira.toISOString(),
      };
      const resumo = `Imagem ${arquivo.nome} pronta (${area}); ela vai junto da sua resposta. ${base.resumo}`;
      return { resumo, artefato };
    },
  });

  return [gerarRelatorio, gerarGrafico];
}
