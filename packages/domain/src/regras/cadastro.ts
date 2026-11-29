// Cadastro e correção de pessoas e veículos (#44, protótipo v14): validade em mm/aaaa,
// celulares separados por `;`, placa nos dois formatos e as pendências da base de pessoas.
import { normalizarPlaca, placaValida } from '../placa';
import { normalizarTelefoneE164 } from './telefone';

/** Níveis de acesso que o cadastro atribui (subconjunto dos papéis). */
export const NIVEIS_CADASTRO = ['condutor', 'gestor_filial', 'gestao_frota', 'diretoria'] as const;
export type NivelCadastro = (typeof NIVEIS_CADASTRO)[number];

export const ROTULO_NIVEL: Record<NivelCadastro, string> = {
  condutor: 'Operacional',
  gestor_filial: 'Gestor de departamento',
  gestao_frota: 'Gestor de frota',
  diretoria: 'Diretoria',
};

export const ERRO_MES_ANO = 'Use o formato mm/aaaa.';
export const ERRO_PLACA = 'Placa inválida. Use ABC-1D23 ou ABC-1234.';

/** "03/2028" → 31/03/2028 (último dia do mês, UTC). Fora do formato = null. */
export function mesAnoParaData(texto: string): Date | null {
  const m = /^\s*(\d{1,2})\s*\/\s*(\d{4})\s*$/.exec(texto);
  if (!m) return null;
  const mes = Number(m[1]);
  const ano = Number(m[2]);
  if (mes < 1 || mes > 12 || ano < 1900 || ano > 2200) return null;
  return new Date(Date.UTC(ano, mes, 0));
}

/** 31/03/2028 → "03/2028". */
export function dataParaMesAno(data: Date): string {
  return `${String(data.getUTCMonth() + 1).padStart(2, '0')}/${data.getUTCFullYear()}`;
}

/** A CNH vale até o fim do dia da validade. Sem validade não conta como vencida. */
export function cnhVencida(validade: Date | null, agora: Date): boolean {
  if (!validade) return false;
  const fim = Date.UTC(validade.getUTCFullYear(), validade.getUTCMonth(), validade.getUTCDate());
  return fim + 86_400_000 <= agora.getTime();
}

export type ResultadoCelulares =
  { ok: true; telefones: string[] } | { ok: false; mensagem: string; invalido: string };

/**
 * Celulares digitados (separados por `;`) → E.164 sem repetição. Aceita DDD + número (10 ou
 * 11 dígitos), com ou sem o 55. Texto vazio = lista vazia.
 */
export function lerCelulares(texto: string): ResultadoCelulares {
  const telefones: string[] = [];
  for (const bruto of texto.split(';')) {
    const valor = bruto.trim();
    if (!valor) continue;
    const digitos = valor.replace(/\D/g, '');
    const nacional = digitos.startsWith('55') && digitos.length >= 12 ? digitos.slice(2) : digitos;
    const e164 = normalizarTelefoneE164(valor);
    if (!e164 || !/^[1-9]\d{9,10}$/.test(nacional)) {
      return {
        ok: false,
        invalido: valor,
        mensagem: `Celular inválido: ${valor}. Use DDD + número.`,
      };
    }
    if (!telefones.includes(e164)) telefones.push(e164);
  }
  return { ok: true, telefones };
}

export type ResultadoPlaca = { ok: true; placa: string } | { ok: false; mensagem: string };

/** "abc-1d23" → "ABC1D23"; fora dos dois formatos = erro com a mensagem da tela. */
export function lerPlaca(texto: string): ResultadoPlaca {
  return placaValida(texto)
    ? { ok: true, placa: normalizarPlaca(texto) }
    : { ok: false, mensagem: ERRO_PLACA };
}

export interface PessoaPendencias {
  ativo: boolean;
  papel: string;
  telefones: readonly string[];
  cnhValidade: Date | null;
}

export interface Pendencias {
  /** Pessoa ativa de operação sem nenhum celular: não entra no app nem no WhatsApp. */
  semCelular: boolean;
  cnhVencida: boolean;
}

export function pendenciasPessoa(p: PessoaPendencias, agora: Date): Pendencias {
  return {
    semCelular: p.ativo && p.papel === 'condutor' && p.telefones.length === 0,
    cnhVencida: cnhVencida(p.cnhValidade, agora),
  };
}
