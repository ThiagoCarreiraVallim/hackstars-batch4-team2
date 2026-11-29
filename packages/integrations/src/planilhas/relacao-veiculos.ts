// Planilha "Relação de veículos" do cliente: uma aba por empresa do grupo, colunas
// PLACA | FILIAL | CONDUTOR | CNH | VALIDADE | TIPO FROTA | USO (MARCA, MODELO e ANO opcionais).
// FILIAL vem como "Cidade - Departamento" em texto livre, às vezes com "(SINISTRADO)".
// Só normaliza e valida (R7); quem grava é a API, depois da prévia.
import {
  CONTRATO_TIPOS,
  DEPARTAMENTOS,
  EMPRESAS,
  PLACA_REGEX,
  VEICULO_TIPOS,
  VEICULO_USOS,
  normalizarPlaca,
} from '@frota/domain';
import { z } from 'zod';
import type { ErroImportacao, ResultadoImportacao } from '../csv/telemetria';
import {
  chave,
  normalizarCidade,
  normalizarContrato,
  normalizarDepartamento,
  normalizarEmpresa,
  parseDataPlanilha,
  texto,
} from './normalizar';
import type { Aba, Celula } from './xlsx';

export interface ErroPlanilha extends ErroImportacao {
  aba: string;
}

export interface ResultadoPlanilha<T> extends ResultadoImportacao<T> {
  erros: ErroPlanilha[];
  /** O que ficou de fora sem ser erro (coluna desconhecida, linha ignorada...). */
  avisos: string[];
}

/** Aviso padrão de coluna do cabeçalho que nenhum importador conhece. */
export function avisoColunaIgnorada(cabecalho: Celula | undefined, aba: string): string {
  return `coluna ignorada: "${texto(cabecalho)}" (aba ${aba})`;
}

/** Valores de CONDUTOR que significam "sem condutor fixo" (não viram pessoa). */
const SEM_CONDUTOR = new Set(['sem condutor fixo', 'condutor desligado', 'sem condutor', '-', '']);

const linhaSchema = z.object({
  aba: z.string(),
  linha: z.number().int().positive(),
  empresa: z.enum(EMPRESAS),
  placa: z.string().regex(PLACA_REGEX, 'placa inválida'),
  /** Texto original da coluna FILIAL, para conferência. */
  filialTexto: z.string(),
  cidade: z.string().min(1),
  departamento: z.enum(DEPARTAMENTOS).nullable(),
  sinistrado: z.boolean(),
  condutor: z
    .object({
      nome: z.string().min(1),
      /** 11 dígitos (zeros à esquerda completados); null = sem CNH na planilha. */
      cnh: z
        .string()
        .regex(/^\d{11}$/)
        .nullable(),
      cnhValidade: z.date().nullable(),
    })
    .nullable(),
  contrato: z.enum(CONTRATO_TIPOS),
  uso: z.enum(VEICULO_USOS),
  tipo: z.enum(VEICULO_TIPOS).nullable(),
  marca: z.string().min(1).nullable(),
  modelo: z.string().min(1).nullable(),
  ano: z.number().int().min(1990).max(2100).nullable(),
});
export type LinhaRelacaoVeiculo = z.output<typeof linhaSchema>;

const COLUNAS = {
  placa: ['placa'],
  filial: ['filial'],
  condutor: ['condutor', 'motorista'],
  cnh: ['cnh'],
  validade: ['validade', 'validade cnh', 'validade da cnh'],
  tipoFrota: ['tipo frota', 'tipo de frota'],
  uso: ['uso'],
  marca: ['marca'],
  modelo: ['modelo'],
  ano: ['ano'],
} as const;
type Coluna = keyof typeof COLUNAS;
const OBRIGATORIAS: Coluna[] = ['placa', 'filial', 'tipoFrota'];

function acharCabecalho(linhas: Celula[][]) {
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const chaves = (linhas[i] ?? []).map(chave);
    if (!chaves.includes('placa')) continue;
    const mapa: Partial<Record<Coluna, number>> = {};
    for (const [coluna, nomes] of Object.entries(COLUNAS) as [Coluna, readonly string[]][]) {
      const idx = chaves.findIndex((c) => (nomes as readonly string[]).includes(c));
      if (idx >= 0) mapa[coluna] = idx;
    }
    const usadas = new Set(Object.values(mapa));
    const desconhecidas = chaves.flatMap((c, j) => (c !== '' && !usadas.has(j) ? [j] : []));
    return { indice: i, mapa, desconhecidas };
  }
  return null;
}

/** "Sinop - Serviços (SINISTRADO)" → cidade, departamento, sinistrado. */
export function quebrarFilial(valor: string) {
  const sinistrado = /\(\s*sinistrad[oa]\s*\)/i.test(valor);
  const limpo = valor.replace(/\(\s*sinistrad[oa]\s*\)/gi, '').trim();
  const traco = limpo.search(/\s*[-–]\s*/);
  const cidadeTexto = traco >= 0 ? limpo.slice(0, traco) : limpo;
  const deptoTexto = traco >= 0 ? limpo.slice(traco).replace(/^\s*[-–]\s*/, '') : '';
  return {
    sinistrado,
    cidadeTexto: cidadeTexto.trim(),
    cidade: normalizarCidade(cidadeTexto),
    deptoTexto: deptoTexto.trim(),
    departamento: normalizarDepartamento(deptoTexto),
  };
}

/** CNH como texto de 11 dígitos; "00000000000", 0 ou vazio = sem CNH. */
export function normalizarCnh(valor: Celula | undefined): string | null | undefined {
  const digitos = texto(valor).replace(/\D/g, '');
  if (!digitos || /^0+$/.test(digitos)) return null;
  if (digitos.length > 11) return undefined;
  return digitos.padStart(11, '0');
}

function tipoDoUso(uso: string, modelo: string | null): LinhaRelacaoVeiculo['tipo'] {
  if (/\bmoto\b/.test(uso) || /\bmoto\b/.test(chave(modelo))) return 'moto';
  return null;
}

export function importarRelacaoVeiculos(abas: Aba[]): ResultadoPlanilha<LinhaRelacaoVeiculo> {
  const resultado: ResultadoPlanilha<LinhaRelacaoVeiculo> = {
    validos: [],
    erros: [],
    avisos: [],
    totalLinhas: 0,
  };
  const placasVistas = new Map<string, string>();

  for (const aba of abas) {
    const cabecalho = acharCabecalho(aba.linhas);
    if (!cabecalho) {
      // aba sem a coluna PLACA (ex.: resumo) é ignorada, desde que não esteja vazia de vez
      if (aba.linhas.some((l) => l.some((c) => texto(c) !== ''))) {
        resultado.erros.push({
          aba: aba.nome,
          linha: 1,
          mensagens: ['cabeçalho com a coluna PLACA não encontrado'],
        });
      }
      continue;
    }
    const empresa = normalizarEmpresa(aba.nome);
    const ausentes = OBRIGATORIAS.filter((c) => cabecalho.mapa[c] === undefined);
    if (!empresa || ausentes.length > 0) {
      resultado.erros.push({
        aba: aba.nome,
        linha: cabecalho.indice + 1,
        mensagens: [
          ...(empresa ? [] : [`aba "${aba.nome}" não corresponde a uma empresa do grupo`]),
          ...ausentes.map((c) => `coluna obrigatória ausente: "${COLUNAS[c][0].toUpperCase()}"`),
        ],
      });
      continue;
    }

    const linhaCabecalho = aba.linhas[cabecalho.indice] ?? [];
    for (const j of cabecalho.desconhecidas) {
      resultado.avisos.push(avisoColunaIgnorada(linhaCabecalho[j], aba.nome));
    }

    const col = (linha: Celula[], c: Coluna) => {
      const i = cabecalho.mapa[c];
      return i === undefined ? null : (linha[i] ?? null);
    };

    for (let i = cabecalho.indice + 1; i < aba.linhas.length; i++) {
      const celulas = aba.linhas[i] ?? [];
      if (celulas.every((c) => texto(c) === '')) continue;
      const linha = i + 1;
      resultado.totalLinhas++;
      const mensagens: string[] = [];

      const placa = normalizarPlaca(texto(col(celulas, 'placa')));
      if (!PLACA_REGEX.test(placa)) mensagens.push(`placa inválida: "${placa}"`);
      const filialTexto = texto(col(celulas, 'filial'));
      const filial = quebrarFilial(filialTexto);
      if (!filialTexto) mensagens.push('FILIAL vazia');
      else if (!filial.cidade) mensagens.push(`cidade desconhecida: "${filial.cidadeTexto}"`);
      if (filial.departamento === undefined) {
        mensagens.push(`departamento desconhecido: "${filial.deptoTexto}"`);
      }

      const tipoFrota = texto(col(celulas, 'tipoFrota'));
      const contrato = normalizarContrato(tipoFrota);
      if (!contrato) mensagens.push(`TIPO FROTA desconhecido: "${tipoFrota}"`);

      const nomeCondutor = texto(col(celulas, 'condutor'));
      const semCondutor = SEM_CONDUTOR.has(chave(nomeCondutor));
      const cnh = normalizarCnh(col(celulas, 'cnh'));
      if (cnh === undefined) mensagens.push('CNH com mais de 11 dígitos');
      const validade = parseDataPlanilha(col(celulas, 'validade'));
      if (validade === undefined) mensagens.push('VALIDADE da CNH inválida');

      const uso = chave(col(celulas, 'uso'));
      const modelo = texto(col(celulas, 'modelo')) || null;
      const anoTexto = texto(col(celulas, 'ano'));

      const candidato = {
        aba: aba.nome,
        linha,
        empresa,
        placa,
        filialTexto,
        cidade: filial.cidade ?? '',
        departamento: filial.departamento ?? null,
        sinistrado: filial.sinistrado,
        condutor: semCondutor
          ? null
          : { nome: nomeCondutor, cnh: cnh ?? null, cnhValidade: validade ?? null },
        contrato: contrato ?? 'proprio',
        uso: semCondutor || uso.includes('coletivo') ? 'coletivo' : 'individual',
        tipo: tipoDoUso(uso, modelo),
        marca: texto(col(celulas, 'marca')) || null,
        modelo,
        ano: anoTexto ? Number(anoTexto) : null,
      };
      const validado = linhaSchema.safeParse(candidato);
      // as mensagens próprias acima explicam melhor; zod só completa o que elas não cobrem
      if (!validado.success && mensagens.length === 0) {
        mensagens.push(
          ...validado.error.issues.map((issue) =>
            issue.path[0] === 'placa'
              ? `placa inválida: "${placa}"`
              : `${issue.path.join('.')}: ${issue.message}`,
          ),
        );
      }
      const anterior = placasVistas.get(placa);
      if (placa && anterior) mensagens.push(`placa repetida (já aparece em ${anterior})`);

      if (mensagens.length > 0 || !validado.success) {
        resultado.erros.push({ aba: aba.nome, linha, mensagens: [...new Set(mensagens)] });
        continue;
      }
      placasVistas.set(placa, `${aba.nome}, linha ${linha}`);
      resultado.validos.push(validado.data);
    }
  }
  return resultado;
}
