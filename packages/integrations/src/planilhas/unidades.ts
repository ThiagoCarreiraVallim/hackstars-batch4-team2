// Mapa unidade → cidade (o Prime não informa a cidade da unidade). Arquivo `.csv` com `;`,
// UTF-8 com ou sem BOM, cabeçalho `unidade;cidade;uf`; também aceita a 1ª aba de um .xlsx.
// A API aplica em todas as filiais com o mesmo código de unidade (`codigoUnidade`).
// Só normaliza e valida (R7); quem grava é a API.
import Papa from 'papaparse';
import { z } from 'zod';
import { CODIGOS_UNIDADE_INEXISTENTE, chave, codigoUnidade, texto } from './normalizar';
import { avisoColunaIgnorada, type ResultadoPlanilha } from './relacao-veiculos';
import type { Aba, Celula } from './xlsx';

/** As 27 unidades da federação. */
export const UFS: readonly string[] = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
];

export interface LinhaUnidade {
  aba: string;
  linha: number;
  /** Texto da coluna unidade, espaços normalizados. */
  unidade: string;
  /** `codigoUnidade(unidade)`. */
  codigo: string;
  cidade: string;
  /** Sigla maiúscula. */
  uf: string;
}

const linhaSchema = z.object({
  aba: z.string(),
  linha: z.number().int().positive(),
  unidade: z.string().min(1).max(60),
  codigo: z.string().min(1),
  cidade: z.string().min(1).max(80),
  uf: z.string().refine((uf) => UFS.includes(uf)),
}) satisfies z.ZodType<LinhaUnidade>;

const COLUNAS = ['unidade', 'cidade', 'uf'] as const;
type Coluna = (typeof COLUNAS)[number];

/** CSV `;` (UTF-8, BOM opcional) como uma aba `csv`; célula vazia vira null. */
export function lerCsvUnidades(conteudo: Uint8Array | string): Aba[] {
  const textoCsv = (
    typeof conteudo === 'string' ? conteudo : new TextDecoder('utf-8').decode(conteudo)
  ).replace(/^\uFEFF/, '');
  const { data } = Papa.parse<string[]>(textoCsv, { delimiter: ';' });
  const linhas: Celula[][] = data.map((linha) => linha.map((c) => (c.trim() === '' ? null : c)));
  // o "\n" final vira uma linha vazia a mais
  if (linhas.length > 0 && linhas.at(-1)!.every((c) => c === null)) linhas.pop();
  return [{ nome: 'csv', linhas }];
}

function acharCabecalho(linhas: Celula[][]) {
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const chaves = (linhas[i] ?? []).map(chave);
    if (!chaves.includes('unidade')) continue;
    const mapa: Partial<Record<Coluna, number>> = {};
    for (const c of COLUNAS) {
      const j = chaves.indexOf(c);
      if (j >= 0) mapa[c] = j;
    }
    const usadas = new Set(Object.values(mapa));
    const desconhecidas = chaves.flatMap((c, j) => (c !== '' && !usadas.has(j) ? [j] : []));
    return { indice: i, mapa, desconhecidas };
  }
  return null;
}

/** Lê a 1ª aba (CSV ou .xlsx). Erro por linha; coluna extra e unidade inexistente = aviso. */
export function importarUnidades(abas: Aba[]): ResultadoPlanilha<LinhaUnidade> {
  const resultado: ResultadoPlanilha<LinhaUnidade> = {
    validos: [],
    erros: [],
    avisos: [],
    totalLinhas: 0,
  };
  const aba = abas[0];
  if (!aba) {
    resultado.erros.push({ aba: '', linha: 1, mensagens: ['arquivo sem linhas'] });
    return resultado;
  }
  const cabecalho = acharCabecalho(aba.linhas);
  const ausentes = COLUNAS.filter((c) => cabecalho?.mapa[c] === undefined);
  if (!cabecalho || ausentes.length > 0) {
    resultado.erros.push({
      aba: aba.nome,
      linha: (cabecalho?.indice ?? 0) + 1,
      mensagens: ausentes.map((c) => `coluna obrigatória ausente: "${c}"`),
    });
    return resultado;
  }
  const linhaCabecalho = aba.linhas[cabecalho.indice] ?? [];
  for (const j of cabecalho.desconhecidas) {
    resultado.avisos.push(avisoColunaIgnorada(linhaCabecalho[j], aba.nome));
  }

  const vistas = new Map<string, string>();
  for (let i = cabecalho.indice + 1; i < aba.linhas.length; i++) {
    const celulas = aba.linhas[i] ?? [];
    const col = (c: Coluna) => texto(celulas[cabecalho.mapa[c]!]);
    const unidade = col('unidade');
    const cidade = col('cidade');
    const uf = col('uf').toUpperCase();
    if (!unidade && !cidade && !uf) continue;
    const linha = i + 1;
    resultado.totalLinhas++;
    const codigo = codigoUnidade(unidade);
    if (CODIGOS_UNIDADE_INEXISTENTE.has(codigo)) {
      resultado.avisos.push(
        `linha ${linha} (aba ${aba.nome}): unidade inexistente: ${codigo}; linha ignorada`,
      );
      continue;
    }
    const mensagens: string[] = [];
    if (!unidade) mensagens.push('unidade vazia');
    else if (unidade.length > 60) mensagens.push('unidade com mais de 60 caracteres');
    if (!cidade) mensagens.push('cidade vazia');
    else if (cidade.length > 80) mensagens.push('cidade com mais de 80 caracteres');
    if (!UFS.includes(uf)) mensagens.push(uf ? `UF inválida: "${uf}"` : 'UF vazia');
    const anterior = codigo ? vistas.get(codigo) : undefined;
    if (anterior) mensagens.push(`unidade repetida (já em ${anterior})`);
    const validado = linhaSchema.safeParse({ aba: aba.nome, linha, unidade, codigo, cidade, uf });
    if (mensagens.length > 0 || !validado.success) {
      resultado.erros.push({
        aba: aba.nome,
        linha,
        mensagens:
          mensagens.length > 0
            ? mensagens
            : (validado.error?.issues ?? []).map((issue) => `${issue.path.join('.')} inválido`),
      });
      continue;
    }
    vistas.set(codigo, `${aba.nome}, linha ${linha}`);
    resultado.validos.push(validado.data);
  }
  return resultado;
}
