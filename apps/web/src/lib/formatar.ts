// Formatação pt-BR para a tela (R$ 1.240,00 · 84.312 km · 28/11/2026). Fuso de MT.
import { mascararCpf } from '@frota/domain';

const FUSO = 'America/Cuiaba';

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const decimal1 = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Troca o espaço especial (U+00A0) do Intl por espaço comum, para texto e testes estáveis. */
const limpar = (s: string) => s.replace(/\u00a0/g, ' ');

export function formatarMoeda(valor: number): string {
  return limpar(moeda.format(valor));
}

export function formatarNumero(valor: number): string {
  return inteiro.format(valor);
}

export function formatarKm(km: number): string {
  return `${inteiro.format(km)} km`;
}

export function formatarKmPorLitro(valor: number): string {
  return `${decimal1.format(valor)} km/L`;
}

export function formatarPercentual(fracao: number): string {
  return `${Math.round(fracao * 100)}%`;
}

export function formatarData(data: Date): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO }).format(data);
}

export function formatarDataCurta(data: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
  }).format(data);
}

export function formatarDataHora(data: Date): string {
  const d = formatarDataCurta(data);
  const h = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
  }).format(data);
  return `${d} ${h}`;
}

/** "há 12 min", "há 2 h", "há 3 dias". */
export function tempoRelativo(data: Date, agora: Date): string {
  const min = Math.max(0, Math.round((agora.getTime() - data.getTime()) / 60_000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/** "QBX4F21" → "QBX-4F21" (exibição; o domínio guarda sem hífen). */
export function formatarPlaca(placa: string): string {
  return placa.length === 7 ? `${placa.slice(0, 3)}-${placa.slice(3)}` : placa;
}

/** Ano do modelo; o Prime às vezes não informa (INDISPONIVEL). */
export function formatarAno(ano: number | null): string {
  return ano === null ? 'ano não informado' : String(ano);
}

/** CPF na tela: mascarado sem `dados_pessoais:ler` (R1); null = cadastro sem CPF. */
export function exibirCpf(cpf: string | null, verDadosPessoais: boolean): string {
  if (!cpf) return 'sem CPF';
  return verDadosPessoais ? cpf : mascararCpf(cpf);
}
