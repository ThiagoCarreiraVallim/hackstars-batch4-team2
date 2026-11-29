// Exportação da tabela dinâmica em CSV para o Excel em pt-BR: separador `;`, decimal com
// vírgula, BOM UTF-8 e linha/coluna "Total". Leva tudo (sem o recorte de 20 × 12 da tela).
import { ROTULOS_DIMENSAO_VISAO, ROTULOS_INDICADOR_VISAO, type ConfigVisao } from './config';
import { rotuloDe, type DadosVisao, type Pivo } from './pivo';

export const BOM = '\uFEFF';

function campo(texto: string): string {
  return /[;"\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

function numero(config: ConfigVisao, valor: number): string {
  const casas = config.indicador === 'bloqueios' ? 0 : 2;
  return valor.toFixed(casas).replace('.', ',');
}

/** "Gasto (R$) por Mês e Tipo de gasto". */
export function tituloDaVisao(config: ConfigVisao): string {
  const base = `${ROTULOS_INDICADOR_VISAO[config.indicador]} por ${ROTULOS_DIMENSAO_VISAO[config.linhas]}`;
  return config.colunas ? `${base} e ${ROTULOS_DIMENSAO_VISAO[config.colunas]}` : base;
}

export function paraCsv(pivo: Pivo, config: ConfigVisao, dados: DadosVisao): string {
  const canto = config.colunas
    ? `${ROTULOS_DIMENSAO_VISAO[config.linhas]} \\ ${ROTULOS_DIMENSAO_VISAO[config.colunas]}`
    : ROTULOS_DIMENSAO_VISAO[config.linhas];
  const cabecalho = [
    canto,
    ...pivo.colunas.map((c) => rotuloDe(dados, config.colunas!, c)),
    'Total',
  ];
  const linhas = pivo.linhas.map((l) => [
    rotuloDe(dados, config.linhas, l),
    ...pivo.colunas.map((c) => numero(config, pivo.valor(l, c))),
    numero(config, pivo.totalLinha(l)),
  ]);
  const total = [
    'Total',
    ...pivo.colunas.map((c) => numero(config, pivo.totalColuna(c))),
    numero(config, pivo.total),
  ];
  return (
    BOM + [cabecalho, ...linhas, total].map((l) => l.map(campo).join(';')).join('\r\n') + '\r\n'
  );
}

function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** `visao-gasto-por-mes-e-tipo-de-gasto-2025-01-2025-12.csv`. */
export function nomeDoCsv(config: ConfigVisao): string {
  const indicador = { gasto: 'gasto', litros: 'litros', bloqueios: 'bloqueios' }[config.indicador];
  const partes = [indicador, 'por', ROTULOS_DIMENSAO_VISAO[config.linhas]];
  if (config.colunas) partes.push('e', ROTULOS_DIMENSAO_VISAO[config.colunas]);
  return `visao-${slug(partes.join(' '))}-${config.periodo.de}-${config.periodo.ate}.csv`;
}
