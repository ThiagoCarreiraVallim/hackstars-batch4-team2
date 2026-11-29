// Limite de tentativas em memória (janela fixa). Serve a POST /auth/identificar: 5 por
// celular e 30 por IP a cada 10 min. Uma instância da API só; com várias, troque por Redis.

export class LimiteTentativas {
  private readonly contagem = new Map<string, { total: number; desde: number }>();

  constructor(
    private readonly maximo: number,
    private readonly janelaMs: number,
    private readonly agora: () => number = Date.now,
  ) {}

  /** Conta uma tentativa. Devolve false se a chave passou do máximo na janela. */
  registrar(chave: string): boolean {
    const t = this.agora();
    const atual = this.contagem.get(chave);
    if (!atual || t - atual.desde >= this.janelaMs) {
      this.contagem.set(chave, { total: 1, desde: t });
      this.limpar(t);
      return true;
    }
    atual.total++;
    return atual.total <= this.maximo;
  }

  /** Evita crescer sem limite: descarta janelas vencidas quando o mapa fica grande. */
  private limpar(t: number) {
    if (this.contagem.size < 10_000) return;
    for (const [chave, v] of this.contagem) {
      if (t - v.desde >= this.janelaMs) this.contagem.delete(chave);
    }
  }
}
