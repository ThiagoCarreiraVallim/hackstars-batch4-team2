// Argumentos e saída do CLI importar:prime (testáveis sem processo nem banco).
import { ErroCargaPrime, type ResumoCargaPrime } from './importar-prime-gravar';

export interface ArgumentosImportarPrime {
  dir: string;
  empresa: number;
  grupo?: string;
  /** Só lê, valida e pseudonimiza; não grava. */
  validar: boolean;
}

export const USO_IMPORTAR_PRIME =
  'Uso: pnpm --filter @frota/db importar:prime -- --dir <pasta> --empresa <código Prime> ' +
  '[--grupo amazonia|araguaia|tratormaq] [--validar]';

export function lerArgumentosImportarPrime(
  argv: string[],
  grupos: readonly string[],
): ArgumentosImportarPrime | { erro: string } {
  const valores: Record<string, string> = {};
  let validar = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--') continue;
    if (a === '--validar') {
      validar = true;
      continue;
    }
    const m = /^--(dir|empresa|grupo)(?:=(.*))?$/.exec(a);
    if (!m) return { erro: `Argumento desconhecido: ${a}\n${USO_IMPORTAR_PRIME}` };
    const valor = m[2] ?? argv[++i];
    if (!valor || valor.startsWith('--'))
      return { erro: `Falta o valor de --${m[1]}.\n${USO_IMPORTAR_PRIME}` };
    valores[m[1]!] = valor;
  }
  if (!valores.dir || !valores.empresa) return { erro: USO_IMPORTAR_PRIME };
  const empresa = Number(valores.empresa);
  if (!Number.isInteger(empresa) || empresa <= 0) {
    return { erro: '--empresa é o código numérico do cliente no Prime.' };
  }
  if (valores.grupo && !grupos.includes(valores.grupo)) {
    return { erro: `--grupo deve ser um de: ${grupos.join(', ')}.` };
  }
  return { dir: valores.dir, empresa, ...(valores.grupo && { grupo: valores.grupo }), validar };
}

/**
 * Mensagem de falha da carga para o terminal, sem nenhum valor do arquivo. O erro do Postgres
 * chega embrulhado (drizzle 0.45: DrizzleQueryError, `message` = "Failed query: <sql>
 * params: <valores>"); os valores da linha estão ali e na mensagem do driver. Daqui só saem o
 * código SQLSTATE e o nome da constraint, lidos de `cause` (ou do próprio erro).
 */
export function mensagemDeFalha(e: unknown): string {
  if (e instanceof ErroCargaPrime) return `Falhou: ${e.message}`;
  const objeto = (x: unknown) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});
  const raiz = objeto(e);
  const pg = 'cause' in raiz && raiz.cause ? objeto(raiz.cause) : raiz;
  const texto = (x: unknown) => (typeof x === 'string' && /^[\w.-]{1,63}$/.test(x) ? x : null);
  const codigo = texto(pg.code);
  const constraint = texto(pg.constraint_name) ?? texto(pg.constraint);
  if (codigo) {
    return `Falhou no banco (${codigo}${constraint ? `, ${constraint}` : ''}); nada foi gravado.`;
  }
  const tipo = texto(raiz.name) ?? 'erro desconhecido';
  return `Falhou (${tipo}); nada foi gravado. Detalhe omitido: pode citar dado do arquivo.`;
}

/** Campos descartados pela varredura, por coluna (só contagens). */
export function limposEmTexto(limpos: Record<string, number>): string {
  const itens = Object.entries(limpos).sort(([a], [b]) => a.localeCompare(b));
  if (itens.length === 0) return 'Varredura de dado pessoal em texto livre: nenhum campo limpo.';
  const total = itens.reduce((s, [, n]) => s + n, 0);
  return [
    `Varredura de dado pessoal em texto livre: ${total} campos limpos (gravados vazios):`,
    ...itens.map(([coluna, n]) => `  ${coluna}: ${n}`),
  ].join('\n');
}

/** Só contagens (nenhum nome, placa ou documento, nem fictício). */
export function resumoEmTexto(r: ResumoCargaPrime): string {
  const c = (x: { criados: number; atualizados: number }) =>
    `${x.criados} novos, ${x.atualizados} atualizados`;
  return [
    `Importação ${r.importacaoId} (empresa ${r.empresa}) concluída, dados pseudonimizados:`,
    `  filiais (unidades) novas: ${r.filiais} · subunidades novas: ${r.subunidades}`,
    `  veículos: ${c(r.veiculos)}, ${r.veiculos.soNoHistorico} só no histórico, ${r.veiculos.deOutraEmpresa} já de outra empresa, ${r.veiculos.preservados} cadastrados fora do Prime (não alterados)`,
    `  condutores: ${c(r.condutores)}, ${r.condutores.soNoHistorico} só no histórico, ${r.condutores.deOutraEmpresa} já de outra empresa, ${r.condutores.preservados} cadastrados fora do Prime (não alterados)`,
    `  postos: ${r.postos} · preços: ${r.precos.novos} novos, ${r.precos.jaGravados} já gravados`,
    `  abastecimentos: ${c(r.abastecimentos)}, ${r.abastecimentos.semCondutor} sem condutor`,
    `  linhas: ${r.linhasTotal} lidas, ${r.linhasErro} com erro (em importacoes.erros), ${r.linhasPuladas} puladas, ${r.duplicadas} repetidas entre arquivos, ${r.avisos} avisos (em importacoes.avisos)`,
    limposEmTexto(r.limpos),
  ].join('\n');
}
