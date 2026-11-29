// Cadastro de condutores do Prime (`json/condutor.json`, aba "Condutores"). Tem dado pessoal
// (nome, CPF, CNH, RG, nascimento, telefone, e-mail): o resultado daqui SEMPRE passa por
// anonimizarCondutor antes de ser gravado, e as mensagens nunca repetem esses valores.
import { z } from 'zod';
import {
  ativoPrime,
  cnhPrime,
  cpfPrime,
  dataHoraPrime,
  diaPrime,
  digitosPrime,
  extrairLinhas,
  inteiroPrime,
  leitor,
  resultadoVazio,
  textoPrime,
  type ResultadoPrime,
} from './normalizar';

const condutorPrimeSchema = z.object({
  linha: z.number().int().nonnegative(),
  codigoPrime: z.number().int().nonnegative(),
  nome: z.string().min(1),
  cpf: z
    .string()
    .regex(/^\d{11}$/)
    .nullable(),
  cnh: z.string().regex(/^\d{11}$/),
  cnhCategoria: z.string().max(5).nullable(),
  cnhValidade: z.date().nullable(),
  cnhEmissao: z.date().nullable(),
  rg: z.string().nullable(),
  nascimento: z.date().nullable(),
  /** Só dígitos, com DDD (10 ou 11). */
  telefone: z
    .string()
    .regex(/^\d{10,11}$/)
    .nullable(),
  email: z.string().nullable(),
  cargo: z.string().nullable(),
  unidade: z.string().nullable(),
  subunidade: z.string().nullable(),
  ativo: z.boolean(),
  cadastradoEm: z.date().nullable(),
});
export type CondutorPrime = z.output<typeof condutorPrimeSchema>;

export function importarCondutoresPrime(json: unknown): ResultadoPrime<CondutorPrime> {
  const r = resultadoVazio<CondutorPrime>();
  const linhas = extrairLinhas(json, 'reg_condutor');
  if (linhas === null) {
    r.erros.push({ linha: 0, mensagens: ['formato do arquivo de condutores não reconhecido'] });
    return r;
  }
  const registros = new Map<number, number>();

  for (const { linha, dados } of linhas) {
    r.totalLinhas++;
    const col = leitor(dados);
    const msgs: string[] = [];

    const codigo = inteiroPrime(col('reg_condutor'));
    if (codigo === null || codigo === undefined || codigo < 0) msgs.push('reg_condutor inválido');
    else if (registros.has(codigo)) {
      msgs.push(`reg_condutor repetido (já na linha ${registros.get(codigo)})`);
    }
    const nome = textoPrime(col('nm_condutor'));
    if (!nome) msgs.push('nm_condutor vazio');
    const cnh = cnhPrime(col('cnh_condutor'));
    if (!cnh) msgs.push('cnh_condutor ausente ou inválida');

    const cpf = cpfPrime(col('cpf_condutor'));
    if (cpf === undefined) {
      r.avisos.push({ linha, mensagem: 'cpf_condutor com formato inválido: gravado sem CPF' });
    }
    const validade = diaPrime(col('val_condutor'));
    if (validade === undefined) {
      r.avisos.push({ linha, mensagem: 'val_condutor ilegível: gravado sem validade' });
    }
    const tel = digitosPrime(col('tel_condutor'));
    const telefone = tel && /^\d{10,11}$/.test(tel) ? tel : null;
    const emailTexto = textoPrime(col('email_condutor'));
    const email =
      emailTexto && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTexto) ? emailTexto.toLowerCase() : null;

    if (msgs.length > 0) {
      r.erros.push({ linha, mensagens: msgs });
      continue;
    }
    const candidato = {
      linha,
      codigoPrime: codigo,
      nome,
      cpf: cpf ?? null,
      cnh,
      cnhCategoria: textoPrime(col('cat_condutor'))?.toUpperCase() ?? null,
      cnhValidade: validade ?? null,
      cnhEmissao: diaPrime(col('dt_emissao_cnh')) ?? null,
      rg: digitosPrime(col('rg_condutor')),
      nascimento: diaPrime(col('dtnasc_condutor')) ?? null,
      telefone,
      email,
      cargo: textoPrime(col('cargo')),
      unidade: textoPrime(col('nm_unidade')),
      subunidade: textoPrime(col('nm_subunidade')),
      ativo: ativoPrime(col('status_condutor'), col('id_status')),
      cadastradoEm: dataHoraPrime(col('dt_cadastro_condutor')) ?? null,
    };
    const ok = condutorPrimeSchema.safeParse(candidato);
    if (!ok.success) {
      r.erros.push({
        linha,
        mensagens: ok.error.issues.map((i) => `${i.path.join('.')} inválido`),
      });
      continue;
    }
    registros.set(ok.data.codigoPrime, linha);
    r.validos.push(ok.data);
  }
  return r;
}
