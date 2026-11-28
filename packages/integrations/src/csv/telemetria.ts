// F02: importação de telemetria sem API (Mobi7, SigaSul) por CSV, com mapeamento de colunas
// por fornecedor. Trocar de rastreador = adicionar um mapeamento. Valida tudo antes de gravar (R7)
// e devolve as linhas inválidas para a prévia de erros.
//
// Os layouts abaixo são PROVISÓRIOS: ajuste quando chegarem exports reais (PLANNING.md §10).
import { PLACA_REGEX, normalizarPlaca } from '@frota/domain';
import Papa from 'papaparse';
import { z } from 'zod';

export const FORNECEDORES_RASTREADOR = ['mobi7', 'sigasul'] as const;
export type FornecedorRastreador = (typeof FORNECEDORES_RASTREADOR)[number];

export interface MapeamentoTelemetria {
  delimitador: ';' | ',';
  /** pt-BR: "1.234,5"; en: "1234.5" */
  formatoNumero: 'pt-BR' | 'en';
  colunas: {
    placa: string;
    condutor?: string;
    inicio: string;
    fim: string;
    kmInicial: string;
    kmFinal: string;
  };
}

export const MAPEAMENTOS: Record<FornecedorRastreador, MapeamentoTelemetria> = {
  mobi7: {
    delimitador: ';',
    formatoNumero: 'pt-BR',
    colunas: {
      placa: 'Placa',
      condutor: 'Motorista',
      inicio: 'Data Inicial',
      fim: 'Data Final',
      kmInicial: 'Odômetro Inicial (km)',
      kmFinal: 'Odômetro Final (km)',
    },
  },
  sigasul: {
    delimitador: ',',
    formatoNumero: 'en',
    colunas: {
      placa: 'PLACA',
      condutor: 'CONDUTOR',
      inicio: 'INICIO',
      fim: 'FIM',
      kmInicial: 'HODOMETRO_INICIAL',
      kmFinal: 'HODOMETRO_FINAL',
    },
  },
};

export interface RegistroTelemetria {
  fornecedor: FornecedorRastreador;
  /** Linha no arquivo (cabeçalho = 1). */
  linha: number;
  placa: string;
  condutor: string | null;
  inicio: Date;
  fim: Date;
  kmInicial: number;
  kmFinal: number;
  kmPercorrido: number;
}

export interface ErroImportacao {
  linha: number;
  mensagens: string[];
}

export interface ResultadoImportacao<T> {
  validos: T[];
  erros: ErroImportacao[];
  totalLinhas: number;
}

/** Fuso de Mato Grosso (America/Cuiaba, sem horário de verão), usado em datas sem offset. */
export const FUSO_MT = '-04:00';
const DATA_BR = /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/** Aceita "dd/mm/aaaa hh:mm[:ss]" (fuso de MT) ou ISO 8601. */
export function parseDataHora(valor: string | undefined): Date | null {
  const v = valor?.trim();
  if (!v) return null;
  const br = DATA_BR.exec(v);
  if (!br && !/^\d{4}-\d{2}-\d{2}/.test(v)) return null;
  const iso = br
    ? `${br[3]}-${br[2]}-${br[1]}T${br[4] ?? '00'}:${br[5] ?? '00'}:${br[6] ?? '00'}${FUSO_MT}`
    : v;
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? null : data;
}

export function parseNumero(valor: string | undefined, formato: 'pt-BR' | 'en'): number | null {
  const v = valor?.trim();
  if (!v) return null;
  const normalizado =
    formato === 'pt-BR' ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, '');
  return /^-?\d+(\.\d+)?$/.test(normalizado) ? Number(normalizado) : null;
}

const registroSchema = z
  .object({
    placa: z
      .string()
      .transform(normalizarPlaca)
      .pipe(z.string().regex(PLACA_REGEX, 'placa inválida')),
    condutor: z.string().nullable(),
    inicio: z.date({ error: 'data inicial inválida' }),
    fim: z.date({ error: 'data final inválida' }),
    kmInicial: z
      .number({ error: 'odômetro inicial inválido' })
      .nonnegative('odômetro inicial negativo'),
    kmFinal: z.number({ error: 'odômetro final inválido' }).nonnegative('odômetro final negativo'),
  })
  .refine((r) => r.fim >= r.inicio, { error: 'data final anterior à inicial', path: ['fim'] })
  .refine((r) => r.kmFinal >= r.kmInicial, {
    error: 'odômetro final menor que o inicial',
    path: ['kmFinal'],
  });

export function importarTelemetriaCsv(
  conteudo: string,
  fornecedor: FornecedorRastreador,
): ResultadoImportacao<RegistroTelemetria> {
  const { delimitador, formatoNumero, colunas } = MAPEAMENTOS[fornecedor];
  const csv = Papa.parse<Record<string, string | undefined>>(conteudo.replace(/^\uFEFF/, ''), {
    header: true,
    delimiter: delimitador,
    skipEmptyLines: false,
    transformHeader: (h) => h.trim(),
  });

  const cabecalho = csv.meta.fields ?? [];
  const obrigatorias = [
    colunas.placa,
    colunas.inicio,
    colunas.fim,
    colunas.kmInicial,
    colunas.kmFinal,
  ];
  const ausentes = obrigatorias.filter((coluna) => !cabecalho.includes(coluna));
  if (ausentes.length > 0) {
    return {
      validos: [],
      erros: [{ linha: 1, mensagens: ausentes.map((c) => `coluna obrigatória ausente: "${c}"`) }],
      totalLinhas: 0,
    };
  }

  const resultado: ResultadoImportacao<RegistroTelemetria> = {
    validos: [],
    erros: [],
    totalLinhas: 0,
  };
  csv.data.forEach((row, index) => {
    const emBranco = Object.values(row).every((v) => typeof v !== 'string' || v.trim() === '');
    if (emBranco) return;
    const linha = index + 2;
    resultado.totalLinhas++;

    const parsed = registroSchema.safeParse({
      placa: row[colunas.placa] ?? '',
      condutor: (colunas.condutor && row[colunas.condutor]?.trim()) || null,
      inicio: parseDataHora(row[colunas.inicio]) ?? undefined,
      fim: parseDataHora(row[colunas.fim]) ?? undefined,
      kmInicial: parseNumero(row[colunas.kmInicial], formatoNumero) ?? undefined,
      kmFinal: parseNumero(row[colunas.kmFinal], formatoNumero) ?? undefined,
    });

    if (!parsed.success) {
      resultado.erros.push({ linha, mensagens: parsed.error.issues.map((i) => i.message) });
      return;
    }
    const r = parsed.data;
    resultado.validos.push({
      fornecedor,
      linha,
      ...r,
      kmPercorrido: Math.round((r.kmFinal - r.kmInicial) * 10) / 10,
    });
  });
  return resultado;
}
