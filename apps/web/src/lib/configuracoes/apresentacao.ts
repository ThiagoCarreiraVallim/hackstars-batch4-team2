// Textos de /configuracoes: quem alterou, quando, e a linha "Versão N · alterada por …".
const FUSO = 'America/Cuiaba';

/** dd/mm/aaaa hh:mm no horário de Cuiabá. */
export function formatarDataHoraCompleta(data: Date): string {
  const dia = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(data);
  const hora = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
  }).format(data);
  return `${dia} ${hora}`;
}

/** Nome para a tela: o de `usuarios`; sem ele, um rótulo para seed, agente e dev. */
export function nomeDoAutor(nome: string | null, sub: string | null): string {
  if (nome?.trim()) return nome.trim();
  if (sub === 'seed') return 'carga inicial';
  if (sub === 'servico') return 'agente';
  if (sub === 'dev') return 'desenvolvimento';
  return 'gestão de frota';
}

export function rodapeVersao(v: {
  versao: number;
  atualizadoPorNome: string | null;
  atualizadoPor: string | null;
  atualizadoEm: Date;
}): string {
  return `Versão ${v.versao} · alterada por ${nomeDoAutor(v.atualizadoPorNome, v.atualizadoPor)} em ${formatarDataHoraCompleta(v.atualizadoEm)}`;
}
