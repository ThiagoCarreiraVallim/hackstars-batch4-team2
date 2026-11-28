// Posse do veículo (quem estava com ele): base para atribuir dano e multa ao condutor.
// "Peguei" (saída) abre a posse; "devolvi" (retorno) fecha; passar a outro condutor fecha a
// atual e abre a do próximo.

export interface PosseAberta {
  condutorId: string;
}

export type DecisaoPosse =
  | { acao: 'abrir'; encerrarAtual: boolean; motivo: string }
  | { acao: 'encerrar'; motivo: string }
  | { acao: 'manter'; motivo: string };

export function decidirPosse(entrada: {
  tipo: 'saida' | 'retorno' | 'passagem';
  condutorId: string;
  posseAberta: PosseAberta | null;
}): DecisaoPosse {
  const { tipo, condutorId, posseAberta } = entrada;
  const mesmaPessoa = posseAberta?.condutorId === condutorId;

  if (tipo === 'retorno') {
    if (mesmaPessoa) return { acao: 'encerrar', motivo: 'Condutor devolveu o veículo.' };
    return {
      acao: 'manter',
      motivo: posseAberta
        ? 'Devolução de quem não estava com o veículo; posse atual mantida.'
        : 'Nenhuma posse aberta para encerrar.',
    };
  }

  if (mesmaPessoa) return { acao: 'manter', motivo: 'O condutor já está com o veículo.' };
  return {
    acao: 'abrir',
    encerrarAtual: posseAberta !== null,
    motivo: posseAberta
      ? tipo === 'passagem'
        ? 'Veículo passado a outro condutor.'
        : 'Outro condutor pegou o veículo; a posse anterior foi encerrada.'
      : 'Condutor pegou o veículo.',
  };
}
