// Tabela "Preços da Rede" do Prime (`precos_rede/AAAA-MM-DD/[HHMM/]precos_rede.json`): o RPA
// grava `{ cliente, relatorio, data, url, tabelas: [{ linhas: [[cabeçalho], [...]] }] }`.
// Postos são empresas (dado público): nada aqui é anonimizado. Preço 0,000 = não vende.
// As colunas "... ANP" e "LAVAGEM ..." vêm zeradas ou com valores sem sentido e são ignoradas.
import { PRODUTOS_POSTO } from '@frota/domain';
import { z } from 'zod';
import {
  COLUNAS_PRECO,
  dataHoraPrime,
  diaPrime,
  digitosPrime,
  extrairLinhas,
  leitor,
  numeroPrime,
  resultadoVazio,
  textoPrime,
  type ResultadoPrime,
} from './normalizar';

const precoRedeSchema = z.object({
  linha: z.number().int().nonnegative(),
  posto: z.object({
    cnpj: z.string().regex(/^\d{14}$/),
    nome: z.string().min(1),
    endereco: z.string().nullable(),
    cidade: z.string().nullable(),
    telefone: z.string().nullable(),
    situacao: z.string().nullable(),
    horario: z.string().nullable(),
  }),
  atualizadoEm: z.date(),
  precos: z.array(z.object({ produto: z.enum(PRODUTOS_POSTO), preco: z.number().positive() })),
});
export type PrecoRedePrime = z.output<typeof precoRedeSchema>;

export interface ResultadoPrecosRede extends ResultadoPrime<PrecoRedePrime> {
  /** Dia do relatório (campo `data` do JSON); null se ausente. */
  coletadoEm: Date | null;
}

export function importarPrecosRedePrime(json: unknown): ResultadoPrecosRede {
  const r: ResultadoPrecosRede = { ...resultadoVazio<PrecoRedePrime>(), coletadoEm: null };
  if (json && typeof json === 'object' && 'data' in json) {
    r.coletadoEm = diaPrime((json as { data: unknown }).data) ?? null;
  }
  const linhas = extrairLinhas(json, 'CNPJ');
  if (linhas === null) {
    r.erros.push({ linha: 0, mensagens: ['formato do arquivo de preços da rede não reconhecido'] });
    return r;
  }
  const vistos = new Map<string, number>();
  for (const { linha, dados } of linhas) {
    r.totalLinhas++;
    const col = leitor(dados);
    const msgs: string[] = [];
    const cnpj = digitosPrime(col('CNPJ'));
    if (!cnpj || cnpj.length !== 14) msgs.push('CNPJ inválido');
    else if (vistos.has(cnpj)) msgs.push(`CNPJ repetido (já na linha ${vistos.get(cnpj)})`);
    const atualizadoEm = dataHoraPrime(col('DATA ATUALIZAÇÃO POSTO'));
    if (!atualizadoEm) msgs.push('DATA ATUALIZAÇÃO POSTO inválida');

    const precos: PrecoRedePrime['precos'] = [];
    for (const [coluna, produto] of COLUNAS_PRECO) {
      const preco = numeroPrime(col(coluna));
      if (preco === undefined) msgs.push(`${coluna} inválido`);
      else if (preco !== null && preco > 0) precos.push({ produto, preco });
    }
    if (msgs.length > 0) {
      r.erros.push({ linha, mensagens: msgs });
      continue;
    }
    const ok = precoRedeSchema.safeParse({
      linha,
      posto: {
        cnpj,
        nome: textoPrime(col('POSTO')),
        endereco: textoPrime(col('ENDEREÇO')),
        cidade: textoPrime(col('CIDADE')),
        telefone: textoPrime(col('TELEFONE')),
        situacao: textoPrime(col('STATUS')),
        horario: textoPrime(col('HORARIO DE FUNCIONAMENTO')),
      },
      atualizadoEm,
      precos,
    });
    if (!ok.success) {
      r.erros.push({
        linha,
        mensagens: ok.error.issues.map((i) => `${i.path.join('.')} inválido`),
      });
      continue;
    }
    vistos.set(ok.data.posto.cnpj, linha);
    r.validos.push(ok.data);
  }
  return r;
}
