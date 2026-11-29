// Base de pessoas do cliente (.xlsx, 1ª aba com cabeçalho nas 15 primeiras linhas), sempre
// pseudonimizada (LGPD). Cada linha é pseudonimizada LOGO depois de lida, antes de qualquer
// validação, erro ou aviso: nome, celular e CNH viram fictícios (`Anonimizador`, o mesmo do
// export do Prime) e o CPF só serve para a chave (`chaveAnonima`), nunca sai daqui. Ficam
// reais: unidade, setor, cargo, categoria e validade da CNH e situação. Coluna fora da lista é
// descartada sem ser lida (minimização) e vira aviso. Erro e aviso citam a coluna, nunca o
// valor de dado pessoal. Só normaliza e valida (R7); quem grava é a API.
import { DEPARTAMENTOS, type DepartamentoCodigo } from '@frota/domain';
import { z } from 'zod';
import type { Anonimizador } from '../prime-export/anonimizar';
import {
  CODIGOS_UNIDADE_INEXISTENTE,
  chave,
  codigoUnidade,
  normalizarDepartamento,
  parseDataPlanilha,
  texto,
} from './normalizar';
import { avisoColunaIgnorada, type ResultadoPlanilha } from './relacao-veiculos';
import type { Aba, Celula } from './xlsx';

export interface LinhaPessoa {
  aba: string;
  linha: number;
  /** HMAC (`identificador('pessoa', ...)`): com CPF, a mesma chave do `importar:prime`. */
  chaveAnonima: string;
  /** Pseudônimo (`anonimizador.nome`). */
  nome: string;
  /** Pseudônimo só com dígitos, DDI 999 (`anonimizador.telefone`); null = sem celular válido. */
  telefone: string | null;
  /** Fictício, 11 dígitos (`anonimizador.cnh`). */
  cnh: string;
  /** Real, maiúsculo (ex.: 'AB'). */
  cnhCategoria: string | null;
  /** Real. */
  cnhValidade: Date | null;
  /** Texto da coluna UNIDADE, espaços normalizados. */
  unidade: string;
  /** `codigoUnidade(unidade)`. */
  unidadeCodigo: string;
  /** Texto real da coluna SETOR. */
  setor: string | null;
  departamento: DepartamentoCodigo | null;
  cargo: string | null;
  ativo: boolean;
  /** true = sem CPF nem matrícula: a chave usa unidade + nome (troca de nome cria outra). */
  semIdentificador: boolean;
}

/** Colunas lidas (nomes comparados com `chave()`). Qualquer outra é descartada com aviso. */
const COLUNAS = {
  nome: ['nome', 'nome completo'],
  unidade: ['unidade'],
  setor: ['setor'],
  cargo: ['cargo'],
  cnhCategoria: ['categoria cnh', 'categoria da cnh', 'cnh categoria'],
  cnhValidade: ['validade cnh', 'validade da cnh', 'cnh validade'],
  situacao: ['situacao', 'ativo'],
  celular: ['celular', 'telefone'],
  cpf: ['cpf'],
  matricula: ['matricula', 'registro'],
  cnh: ['cnh', 'numero cnh', 'numero da cnh'],
} as const;
type Coluna = keyof typeof COLUNAS;
const OBRIGATORIAS: Coluna[] = ['nome', 'unidade'];
/** Rótulo usado nas mensagens (nunca o valor da célula). */
const ROTULOS: Record<Coluna, string> = {
  nome: 'NOME',
  unidade: 'UNIDADE',
  setor: 'SETOR',
  cargo: 'CARGO',
  cnhCategoria: 'CATEGORIA CNH',
  cnhValidade: 'VALIDADE CNH',
  situacao: 'SITUAÇÃO',
  celular: 'CELULAR',
  cpf: 'CPF',
  matricula: 'MATRÍCULA',
  cnh: 'CNH',
};

const SITUACOES: Record<string, boolean> = {
  '': true,
  ativo: true,
  ativa: true,
  sim: true,
  s: true,
  '1': true,
  inativo: false,
  inativa: false,
  desligado: false,
  desligada: false,
  nao: false,
  n: false,
  '0': false,
  true: true,
  false: false,
};

const linhaSchema = z.object({
  aba: z.string(),
  linha: z.number().int().positive(),
  chaveAnonima: z.string().regex(/^[0-9a-f]{32}$/),
  nome: z.string().min(1),
  telefone: z
    .string()
    .regex(/^999\d{10,11}$/)
    .nullable(),
  cnh: z.string().regex(/^\d{11}$/),
  cnhCategoria: z
    .string()
    .regex(/^(ACC|[A-E]{1,2})$/)
    .nullable(),
  cnhValidade: z.date().nullable(),
  unidade: z.string().min(1).max(120),
  unidadeCodigo: z.string().min(1),
  setor: z.string().min(1).nullable(),
  departamento: z.enum(DEPARTAMENTOS).nullable(),
  cargo: z.string().min(1).nullable(),
  ativo: z.boolean(),
  semIdentificador: z.boolean(),
}) satisfies z.ZodType<LinhaPessoa>;

interface Cabecalho {
  indice: number;
  mapa: Partial<Record<Coluna, number>>;
  desconhecidas: number[];
}

function lerCabecalho(chaves: string[], indice: number): Cabecalho {
  const mapa: Partial<Record<Coluna, number>> = {};
  for (const [coluna, nomes] of Object.entries(COLUNAS) as [Coluna, readonly string[]][]) {
    const idx = chaves.findIndex((c) => nomes.includes(c));
    if (idx >= 0) mapa[coluna] = idx;
  }
  const usadas = new Set(Object.values(mapa));
  const desconhecidas = chaves.flatMap((c, j) => (c !== '' && !usadas.has(j) ? [j] : []));
  return { indice, mapa, desconhecidas };
}

/** Linha (das 15 primeiras) com NOME e UNIDADE; senão a primeira que tem uma das duas. */
function acharCabecalho(linhas: Celula[][]): Cabecalho | null {
  let parcial: Cabecalho | null = null;
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const cab = lerCabecalho((linhas[i] ?? []).map(chave), i);
    const tem = OBRIGATORIAS.filter((c) => cab.mapa[c] !== undefined).length;
    if (tem === OBRIGATORIAS.length) return cab;
    if (tem > 0 && !parcial) parcial = cab;
  }
  return parcial;
}

/** CPF com 11 dígitos (como o `importar:prime`); null = ausente; undefined = inválido. */
function normalizarCpf(valor: Celula | undefined): string | null | undefined {
  const d = texto(valor).replace(/\D/g, '');
  if (!d || /^0+$/.test(d)) return null;
  if (d.length > 11) return undefined;
  return d.padStart(11, '0');
}

/** Matrícula: texto; só dígitos perde os zeros à esquerda (o Excel às vezes perde). */
function normalizarMatricula(valor: Celula | undefined): string | null {
  const t = texto(valor);
  if (!t) return null;
  return /^\d+$/.test(t) ? t.replace(/^0+(?=\d)/, '') : t.toUpperCase();
}

export function importarBasePessoas(
  abas: Aba[],
  { anonimizador, empresa }: { anonimizador: Anonimizador; empresa: string },
): ResultadoPlanilha<LinhaPessoa> {
  if (!empresa.trim()) throw new Error('empresa obrigatória para importar a base de pessoas');
  const resultado: ResultadoPlanilha<LinhaPessoa> = {
    validos: [],
    erros: [],
    avisos: [],
    totalLinhas: 0,
  };
  const aba = abas[0];
  if (!aba) {
    resultado.erros.push({ aba: '', linha: 1, mensagens: ['planilha sem abas'] });
    return resultado;
  }
  const cabecalho = acharCabecalho(aba.linhas);
  if (!cabecalho) {
    resultado.erros.push({
      aba: aba.nome,
      linha: 1,
      mensagens: ['cabeçalho com as colunas NOME e UNIDADE não encontrado'],
    });
    return resultado;
  }
  const ausentes = OBRIGATORIAS.filter((c) => cabecalho.mapa[c] === undefined);
  if (ausentes.length > 0) {
    resultado.erros.push({
      aba: aba.nome,
      linha: cabecalho.indice + 1,
      mensagens: ausentes.map((c) => `coluna obrigatória ausente: "${ROTULOS[c]}"`),
    });
    return resultado;
  }
  const linhaCabecalho = aba.linhas[cabecalho.indice] ?? [];
  for (const j of cabecalho.desconhecidas) {
    resultado.avisos.push(avisoColunaIgnorada(linhaCabecalho[j], aba.nome));
  }

  const vistas = new Map<string, string>();
  const colunasLidas = Object.values(cabecalho.mapa);

  for (let i = cabecalho.indice + 1; i < aba.linhas.length; i++) {
    const celulas = aba.linhas[i] ?? [];
    // só as colunas conhecidas são lidas; as descartadas nem entram neste teste
    if (colunasLidas.every((j) => texto(celulas[j]) === '')) continue;
    const linha = i + 1;
    const onde = `linha ${linha} (aba ${aba.nome})`;
    resultado.totalLinhas++;
    const col = (c: Coluna): Celula | undefined => {
      const j = cabecalho.mapa[c];
      return j === undefined ? undefined : celulas[j];
    };
    const mensagens: string[] = [];
    const avisos: string[] = [];

    // 1) pseudonimização: dado pessoal original só existe dentro deste bloco
    const unidade = texto(col('unidade'));
    const unidadeCodigo = codigoUnidade(unidade);
    const { chaveAnonima, nome, telefone, cnh, semIdentificador } = (() => {
      const nomeOriginal = texto(col('nome'));
      const cpf = normalizarCpf(col('cpf'));
      if (cpf === undefined) mensagens.push(`${ROTULOS.cpf} inválido`);
      const matricula = normalizarMatricula(col('matricula'));
      const semId = !cpf && !matricula;
      const k = cpf
        ? anonimizador.identificador('pessoa', `cpf:${cpf}`)
        : matricula
          ? anonimizador.identificador('pessoa', `base:${empresa}:${matricula}`)
          : anonimizador.identificador(
              'pessoa',
              `base:${empresa}:${unidadeCodigo}:${chave(nomeOriginal)}`,
            );
      const celularOriginal = texto(col('celular'));
      const tel = anonimizador.telefone(celularOriginal || null);
      if (celularOriginal && tel === null) {
        avisos.push(`${onde}: ${ROTULOS.celular} inválido; gravado sem telefone`);
      }
      const cnhDigitos = texto(col('cnh')).replace(/\D/g, '');
      const semCnh = !cnhDigitos || /^0+$/.test(cnhDigitos);
      if (cnhDigitos.length > 11) mensagens.push(`${ROTULOS.cnh} com mais de 11 dígitos`);
      return {
        chaveAnonima: k,
        nome: anonimizador.nome(nomeOriginal || null),
        telefone: tel,
        cnh: anonimizador.cnh(semCnh ? k : cnhDigitos)!,
        semIdentificador: semId,
      };
    })();

    // 2) validação, só com valores pseudonimizados ou não pessoais
    if (CODIGOS_UNIDADE_INEXISTENTE.has(unidadeCodigo)) {
      resultado.avisos.push(`${onde}: unidade inexistente: ${unidadeCodigo}; linha ignorada`);
      continue;
    }
    if (!nome) mensagens.push(`${ROTULOS.nome} vazio`);
    if (!unidade) mensagens.push(`${ROTULOS.unidade} vazia`);
    else if (unidade.length > 120) mensagens.push(`${ROTULOS.unidade} com mais de 120 caracteres`);

    const categoriaTexto = texto(col('cnhCategoria'))
      .toUpperCase()
      .replace(/[^A-Z]/g, '');
    const cnhCategoria = categoriaTexto || null;
    if (cnhCategoria && !/^(ACC|[A-E]{1,2})$/.test(cnhCategoria)) {
      mensagens.push(`${ROTULOS.cnhCategoria} inválida`);
    }
    const cnhValidade = parseDataPlanilha(col('cnhValidade'));
    if (cnhValidade === undefined) mensagens.push(`${ROTULOS.cnhValidade} inválida`);

    const situacao = SITUACOES[chave(col('situacao'))];
    if (situacao === undefined) mensagens.push(`${ROTULOS.situacao} inválida`);

    const setor = texto(col('setor')) || null;
    let departamento = normalizarDepartamento(setor ?? '');
    if (departamento === undefined) {
      avisos.push(`${onde}: ${ROTULOS.setor} desconhecido: "${setor}"; sem departamento`);
      departamento = null;
    }

    if (semIdentificador) {
      avisos.push(`${onde}: sem CPF nem matrícula: troca de nome cria outra pessoa`);
    }

    const anterior = vistas.get(chaveAnonima);
    if (anterior) mensagens.push(`pessoa repetida (já em ${anterior})`);

    if (mensagens.length > 0) {
      resultado.erros.push({ aba: aba.nome, linha, mensagens });
      continue;
    }
    const validado = linhaSchema.safeParse({
      aba: aba.nome,
      linha,
      chaveAnonima,
      nome,
      telefone,
      cnh,
      cnhCategoria,
      cnhValidade,
      unidade,
      unidadeCodigo,
      setor,
      departamento,
      cargo: texto(col('cargo')) || null,
      ativo: situacao,
      semIdentificador,
    });
    if (!validado.success) {
      // o schema só vê valores pseudonimizados ou não pessoais: cita o campo, nunca o valor
      resultado.erros.push({
        aba: aba.nome,
        linha,
        mensagens: validado.error.issues.map((issue) => `${issue.path.join('.')} inválido`),
      });
      continue;
    }
    vistas.set(chaveAnonima, `${aba.nome}, linha ${linha}`);
    resultado.avisos.push(...avisos);
    resultado.validos.push(validado.data);
  }
  return resultado;
}
