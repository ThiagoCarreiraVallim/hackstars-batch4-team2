// Código legível da OS (atendimento do WhatsApp ou ordem de serviço manual):
// OS-AAAAMMDD-NNNN, com a data no fuso de Cuiabá e o sequencial do dia.

export const CODIGO_OS_REGEX = /^OS-\d{8}-\d{4}$/;
/** Cuiabá não tem horário de verão: UTC-4 o ano todo. */
const FUSO_CUIABA_MS = -4 * 60 * 60 * 1000;

/** Data AAAAMMDD de `quando` no horário de Cuiabá. */
export function diaCodigoOs(quando: Date): string {
  return new Date(quando.getTime() + FUSO_CUIABA_MS).toISOString().slice(0, 10).replaceAll('-', '');
}

/** `sequencial` começa em 1 a cada dia. */
export function gerarCodigoOs(quando: Date, sequencial: number): string {
  if (!Number.isInteger(sequencial) || sequencial < 1 || sequencial > 9999) {
    throw new RangeError('Sequencial da OS deve ser inteiro de 1 a 9999.');
  }
  return `OS-${diaCodigoOs(quando)}-${String(sequencial).padStart(4, '0')}`;
}

/** Próximo sequencial a partir do maior código já usado no dia (ou null). */
export function proximoSequencialOs(ultimoCodigoDoDia: string | null): number {
  if (!ultimoCodigoDoDia) return 1;
  if (!CODIGO_OS_REGEX.test(ultimoCodigoDoDia)) throw new Error('Código de OS inválido.');
  return Number(ultimoCodigoDoDia.slice(-4)) + 1;
}
