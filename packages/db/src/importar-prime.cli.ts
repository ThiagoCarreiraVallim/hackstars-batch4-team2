// pnpm --filter @frota/db importar:prime -- --dir <pasta> --empresa <código Prime> [--grupo amazonia]
// Carrega o export do Prime de uma empresa, SEMPRE anonimizado (sem PRIME_ANONIMIZACAO_CHAVE
// no ambiente, aborta: não existe modo sem anonimizar). Imprime só contagens.
import { EMPRESAS, type EmpresaCodigo } from '@frota/domain';
import { TAMANHO_MINIMO_CHAVE } from '@frota/integrations';
import { createDb } from './client';
import { prepararCargaPrime } from './importar-prime-carga';
import { gravarCargaPrime } from './importar-prime-gravar';
import { hashDoConjunto, lerPastaPrime } from './importar-prime-pasta';
import { lerArgumentosImportarPrime, resumoEmTexto } from './importar-prime-args';

function sair(mensagem: string): never {
  console.error(mensagem);
  process.exit(1);
}

const args = lerArgumentosImportarPrime(process.argv.slice(2), EMPRESAS);
if ('erro' in args) sair(args.erro);

const chave = process.env.PRIME_ANONIMIZACAO_CHAVE ?? '';
if (chave.length < TAMANHO_MINIMO_CHAVE) {
  sair(
    `PRIME_ANONIMIZACAO_CHAVE ausente ou com menos de ${TAMANHO_MINIMO_CHAVE} caracteres. ` +
      'A carga do Prime só roda anonimizada; peça a chave a quem cuida da carga.',
  );
}

const url = process.env.DATABASE_URL ?? 'postgres://frota:frota@localhost:5432/frota';
const agora = new Date();
const arquivos = await lerPastaPrime(args.dir).catch((e: Error) => sair(e.message));
const carga = prepararCargaPrime(arquivos, {
  chave,
  codigoEmpresa: args.empresa,
  coletadoEmPadrao: agora,
});
console.info(
  `Lidos ${carga.arquivos} arquivos e ${carga.linhasTotal} linhas ` +
    `(${carga.erros.length} com erro, ${carga.avisos.length} avisos).`,
);
if (args.validar) {
  console.info('--validar: nada foi gravado.');
  process.exit(0);
}

const { db, sql } = createDb(url, { max: 1 });
try {
  const resumo = await gravarCargaPrime(db, carga, {
    codigoEmpresa: args.empresa,
    grupo: args.grupo as EmpresaCodigo | undefined,
    arquivoNome: `prime-export empresa ${args.empresa} (${carga.arquivos} arquivos)`,
    sha256: hashDoConjunto(arquivos),
    agora,
    atorId: 'sistema:importar-prime',
  });
  console.info(resumoEmTexto(resumo));
} catch (e) {
  // a mensagem do Postgres pode citar valores da linha: só o código e a constraint saem
  const erro = e as { code?: string; constraint_name?: string; message?: string };
  sair(
    erro.code
      ? `Falhou no banco (${erro.code}${erro.constraint_name ? `, ${erro.constraint_name}` : ''}); nada foi gravado.`
      : `Falhou: ${erro.message ?? 'erro desconhecido'}; nada foi gravado.`,
  );
} finally {
  await sql.end();
}
