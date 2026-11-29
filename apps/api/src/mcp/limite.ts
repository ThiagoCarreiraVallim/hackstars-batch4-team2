// Limite de chamadas por usuário (#99: 60 por minuto), janela deslizante em memória.
// Uma réplica da API só (como hoje); com várias, cada uma conta a sua parte.

export class LimiteChamadas {
  private readonly chamadas = new Map<string, number[]>();

  constructor(
    readonly maximo = 60,
    readonly janelaMs = 60_000,
  ) {}

  /** Conta uma chamada; false = passou do limite (e a chamada não conta). */
  consumir(chave: string, agora = Date.now()): boolean {
    const desde = agora - this.janelaMs;
    const recentes = (this.chamadas.get(chave) ?? []).filter((t) => t > desde);
    if (recentes.length >= this.maximo) {
      this.chamadas.set(chave, recentes);
      return false;
    }
    recentes.push(agora);
    this.chamadas.set(chave, recentes);
    this.limpar(desde);
    return true;
  }

  /** Esquece quem não chama há uma janela inteira (não deixa o mapa crescer sem fim). */
  private limpar(desde: number) {
    if (this.chamadas.size < 1000) return;
    for (const [chave, ts] of this.chamadas) {
      if (!ts.some((t) => t > desde)) this.chamadas.delete(chave);
    }
  }
}
