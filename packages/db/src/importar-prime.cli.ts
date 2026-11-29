// pnpm --filter @frota/db importar:prime -- --dir <pasta> --empresa <código Prime> [--grupo amazonia]
// Carrega o export do Prime de uma empresa, SEMPRE pseudonimizado (sem PRIME_ANONIMIZACAO_CHAVE
// no ambiente, aborta: não existe modo sem pseudonimizar). Imprime só contagens.
import { EMPRESAS, type EmpresaCodigo } from '@frota/domain';
import { TAMANHO_MINIMO_CHAVE } from '@frota/integrations';
import { createDb } from './client';
import { prepararCargaPrime } from './importar-prime-carga';
import { gravarCargaPrime } from './importar-prime-gravar';
import { hashDoConjunto, lerPastaPrime } from './importar-prime-pasta';
import {
  lerArgumentosImportarPrime,
  limposEmTexto,
  mensagemDeFalha,
  resumoEmTexto,
} from './importar-prime-args';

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
      'A carga do Prime só roda pseudonimizada; peça a chave a quem cuida da carga.',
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
    `(${carga.erros.length} com erro, ${carga.duplicadas} repetidas entre arquivos, ` +
    `${carga.avisos.length} avisos).`,
);
console.info(limposEmTexto(carga.limpos));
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
  // nunca e.message: no erro do banco ela traz o SQL e os parâmetros (valores da linha)
  process.exitCode = 1;
  console.error(mensagemDeFalha(e));
} finally {
  await sql.end();
}
