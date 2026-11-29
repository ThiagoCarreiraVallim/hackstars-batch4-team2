// Argumentos e saída do CLI importar:prime (testáveis sem processo nem banco).
import type { ResumoCargaPrime } from './importar-prime-gravar';

export interface ArgumentosImportarPrime {
  dir: string;
  empresa: number;
  grupo?: string;
  /** Só lê, valida e anonimiza; não grava. */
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

/** Só contagens (nenhum nome, placa ou documento, nem fictício). */
export function resumoEmTexto(r: ResumoCargaPrime): string {
  const c = (x: { criados: number; atualizados: number }) =>
    `${x.criados} novos, ${x.atualizados} atualizados`;
  return [
    `Importação ${r.importacaoId} (empresa ${r.empresa}) concluída, dados anonimizados:`,
    `  filiais (unidades) novas: ${r.filiais} · subunidades novas: ${r.subunidades}`,
    `  veículos: ${c(r.veiculos)}, ${r.veiculos.soNoHistorico} só no histórico, ${r.veiculos.deOutraEmpresa} já de outra empresa`,
    `  condutores: ${c(r.condutores)}, ${r.condutores.soNoHistorico} só no histórico, ${r.condutores.deOutraEmpresa} já de outra empresa`,
    `  postos: ${r.postos} · preços: ${r.precos.novos} novos, ${r.precos.jaGravados} já gravados`,
    `  abastecimentos: ${c(r.abastecimentos)}, ${r.abastecimentos.semCondutor} sem condutor`,
    `  linhas: ${r.linhasTotal} lidas, ${r.linhasErro} com erro (em importacoes.erros), ${r.avisos} avisos`,
  ].join('\n');
}
