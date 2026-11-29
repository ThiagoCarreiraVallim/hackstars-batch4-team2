// Textos e montagem dos dados da tela /importacao: cartões das fontes, colunas esperadas,
// selo da situação, contadores da prévia e a amostra das linhas válidas (já mascaradas pela
// API). Tudo puro, para testar sem React.
import type { FonteImportacao, FontePlanilha, Importacao, Previa, ResultadoEnvio } from './api';
import { formatarDataHora, formatarMoeda, formatarNumero } from '../formatar';

/** Cópia de apps/api/src/importacoes/importacoes.service.ts › PLANILHA_FROTA_COM_PRIME. */
export const PLANILHA_FROTA_COM_PRIME =
  'Este banco já tem a frota carregada do Prime (pseudonimizada). A planilha "Relação de ' +
  'veículos" traz placas e CNHs reais e criaria a frota de novo com dado real; atualize os ' +
  'veículos pelo importar:prime (docs/DADOS-REAIS.md).';

export const NENHUMA_IMPORTACAO = 'Nenhuma importação ainda.';

/** Quantas linhas válidas a prévia mostra (a API devolve até 200). */
export const AMOSTRA_MAX = 20;

export type FonteCartao = 'prime' | FontePlanilha;

export interface CartaoFonte {
  fonte: FonteCartao;
  titulo: string;
  descricao: string;
  /** Aviso fixo do cartão (ex. frota com Prime). */
  aviso?: string;
  /** Prime: só leitura, carregado pelo CLI. */
  somenteLeitura?: boolean;
}

export const CARTOES_FONTE: CartaoFonte[] = [
  {
    fonte: 'prime',
    titulo: 'Prime',
    descricao: 'Abastecimentos, veículos e pessoas, já pseudonimizados.',
    somenteLeitura: true,
  },
  {
    fonte: 'planilha_orcamento',
    titulo: 'Custo operacional',
    descricao: 'Previsto e realizado de combustível, locação e manutenção por área.',
  },
  {
    fonte: 'planilha_frota',
    titulo: 'Relação de veículos',
    descricao: 'Placa, filial, tipo de frota e condutor de cada veículo.',
    aviso: PLANILHA_FROTA_COM_PRIME,
  },
  {
    fonte: 'planilha_pessoas',
    titulo: 'Base de pessoas',
    descricao: 'Condutores com unidade, setor, cargo e CNH. Sempre pseudonimizada.',
  },
  {
    fonte: 'planilha_unidades',
    titulo: 'Mapa de unidades',
    descricao: 'Cidade e UF de cada unidade do Prime.',
  },
];

export const ROTULO_FONTE: Record<FontePlanilha, string> = {
  planilha_orcamento: 'Custo operacional',
  planilha_frota: 'Relação de veículos',
  planilha_pessoas: 'Base de pessoas',
  planilha_unidades: 'Mapa de unidades',
};

export function rotuloFonte(fonte: FonteImportacao): string {
  if (fonte === 'prime') return 'Prime';
  return (ROTULO_FONTE as Record<string, string>)[fonte] ?? fonte;
}

export interface ColunasEsperadas {
  fonte: FontePlanilha;
  arquivo: string;
  obrigatorias: string;
  opcionais: string;
  desconhecida: string;
}

/** Tabela do item 2 da issue #51 (a mesma de packages/integrations/CLAUDE.md). */
export const COLUNAS_ESPERADAS: ColunasEsperadas[] = [
  {
    fonte: 'planilha_frota',
    arquivo:
      '.xlsx, uma aba por empresa (nome da aba = empresa), cabeçalho nas 15 primeiras linhas',
    obrigatorias: 'PLACA, FILIAL ("Cidade - Departamento", "(SINISTRADO)" opcional), TIPO FROTA',
    opcionais: 'CONDUTOR/MOTORISTA, CNH, VALIDADE (CNH), USO, MARCA, MODELO, ANO',
    desconhecida: 'ignorada com aviso "coluna ignorada"',
  },
  {
    fonte: 'planilha_orcamento',
    arquivo: '.xlsx, blocos por mês',
    obrigatorias:
      'mês, linha de áreas (ADM, Corporativo, Negócios Digitais, Máquinas, Peças, Serviços), seções CARTÃO / Outros abastecimentos / LOCADORAS / MANUTENÇÃO',
    opcionais: 'linha P R D (previsto, realizado, diferença)',
    desconhecida: 'aviso (coluna ou linha ignorada)',
  },
  {
    fonte: 'planilha_pessoas',
    arquivo: '.xlsx, 1ª aba com cabeçalho',
    obrigatorias: 'NOME, UNIDADE',
    opcionais:
      'SETOR, CARGO, CATEGORIA CNH, VALIDADE CNH, SITUAÇÃO/ATIVO, CELULAR, CPF, MATRÍCULA/REGISTRO, CNH',
    desconhecida: 'descartada (nunca lida nem gravada) e aviso "coluna ignorada"',
  },
  {
    fonte: 'planilha_unidades',
    arquivo: '.csv separado por ";" em UTF-8 (com ou sem BOM) ou .xlsx',
    obrigatorias: 'unidade;cidade;uf',
    opcionais: '—',
    desconhecida: 'aviso',
  },
];

export const NOTA_COLUNAS =
  'Os nomes de coluna comparam sem acento, sem caixa e com espaços normalizados. Coluna obrigatória ausente é erro na linha do cabeçalho e nada daquela aba é gravado.';

export type VarianteBadge = 'ok' | 'atencao' | 'critico' | 'info' | 'neutro';

export const SITUACAO_BADGE: Record<
  Importacao['situacao'],
  { rotulo: string; variant: VarianteBadge }
> = {
  recebida: { rotulo: 'Recebida', variant: 'neutro' },
  validada: { rotulo: 'Validada', variant: 'info' },
  importada: { rotulo: 'Importada', variant: 'ok' },
  falhou: { rotulo: 'Falhou', variant: 'critico' },
};

/** "28/11 14:30 · por ana" */
export function resumoImportacao(i: Importacao): string {
  return `${formatarDataHora(new Date(i.criadoEm))} · por ${i.enviadoPor}`;
}

export interface Contador {
  rotulo: string;
  valor: number;
  tom: VarianteBadge;
}

export function contadoresDaPrevia(r: ResultadoEnvio): Contador[] {
  return [
    { rotulo: 'Linhas lidas', valor: r.importacao.linhasTotal, tom: 'neutro' },
    { rotulo: 'Válidas', valor: r.importacao.linhasValidas, tom: 'ok' },
    { rotulo: 'Com erro', valor: r.erros.length, tom: 'critico' },
    { rotulo: 'Avisos', valor: r.avisos.length, tom: 'atencao' },
  ];
}

/** O botão Aplicar só vale com ao menos uma linha válida. */
export function podeAplicar(r: ResultadoEnvio | null): boolean {
  return !!r && r.importacao.linhasValidas > 0 && !r.aplicada;
}

export function textoConfirmacao(validas: number): string {
  const n = formatarNumero(validas);
  return `Gravar ${n} ${validas === 1 ? 'linha' : 'linhas'}? As linhas com erro ficam de fora.`;
}

export function textoAplicar(validas: number): string {
  if (validas === 1) return 'Aplicar 1 linha válida';
  return `Aplicar ${formatarNumero(validas)} linhas válidas`;
}

export function textoResultado(r: ResultadoEnvio): string {
  const a = r.aplicacao;
  if (!a) return 'Nada foi gravado.';
  return `${formatarNumero(a.criados)} criados e ${formatarNumero(a.atualizados)} atualizados.`;
}

/** Data ISO (ou "AAAA-MM-DD") lida em UTC: a API grava datas sem fuso. */
function dataUtc(iso: string | null, comDia = true): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return comDia ? `${dd}/${mm}/${d.getUTCFullYear()}` : `${mm}/${d.getUTCFullYear()}`;
}

const valor = (v: number | null) => (v === null ? '—' : formatarMoeda(v));
const ou = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === '' ? '—' : String(v);

export interface Amostra {
  colunas: string[];
  /** Colunas com número (alinhadas à direita, `tabular-nums`). */
  numericas: number[];
  linhas: { chave: string; celulas: string[] }[];
  /** Pessoas: dados já pseudonimizados pela API. */
  pseudonimizado: boolean;
}

export function amostraDaPrevia(previa: Previa, max = AMOSTRA_MAX): Amostra {
  const chave = (l: { aba: string; linha: number }) => `${l.aba}:${l.linha}`;
  switch (previa.fonte) {
    case 'planilha_frota':
      return {
        colunas: ['Aba', 'Linha', 'Placa', 'Empresa', 'Cidade', 'Departamento', 'Frota', 'CNH'],
        numericas: [1],
        pseudonimizado: false,
        linhas: previa.linhas.slice(0, max).map((l) => ({
          chave: chave(l),
          celulas: [
            l.aba,
            String(l.linha),
            l.placa,
            l.empresa,
            l.cidade,
            ou(l.departamento),
            l.contrato,
            ou(l.condutor?.cnh),
          ],
        })),
      };
    case 'planilha_orcamento':
      return {
        colunas: ['Aba', 'Linha', 'Mês', 'Área', 'Categoria', 'Origem', 'Previsto', 'Realizado'],
        numericas: [1, 6, 7],
        pseudonimizado: false,
        linhas: previa.linhas.slice(0, max).map((l) => ({
          chave: `${chave(l)}:${l.area}:${l.categoria}`,
          celulas: [
            l.aba,
            String(l.linha),
            dataUtc(l.competencia, false),
            l.areaNome,
            l.categoria,
            l.origem,
            valor(l.previsto),
            valor(l.realizado),
          ],
        })),
      };
    case 'planilha_pessoas':
      return {
        colunas: [
          'Aba',
          'Linha',
          'Nome',
          'Unidade',
          'Setor',
          'Cargo',
          'CNH',
          'Validade CNH',
          'Celular',
          'Situação',
        ],
        numericas: [1],
        pseudonimizado: true,
        linhas: previa.linhas.slice(0, max).map((l) => ({
          chave: chave(l),
          celulas: [
            l.aba,
            String(l.linha),
            l.nome,
            l.unidade,
            ou(l.setor),
            ou(l.cargo),
            l.cnhCategoria ? `${l.cnh} (${l.cnhCategoria})` : l.cnh,
            dataUtc(l.cnhValidade),
            ou(l.telefone),
            l.ativo ? 'Ativo' : 'Inativo',
          ],
        })),
      };
    case 'planilha_unidades':
      return {
        colunas: ['Aba', 'Linha', 'Unidade', 'Código', 'Cidade', 'UF'],
        numericas: [1],
        pseudonimizado: false,
        linhas: previa.linhas.slice(0, max).map((l) => ({
          chave: chave(l),
          celulas: [l.aba, String(l.linha), l.unidade, l.codigo, l.cidade, l.uf],
        })),
      };
  }
}
