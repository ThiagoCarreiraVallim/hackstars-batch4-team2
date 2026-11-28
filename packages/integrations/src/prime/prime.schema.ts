// Contrato da API Prime (abastecimento). A documentação real ainda não foi recebida
// (PLANNING.md §10): este contrato é o que o mock (infra/prime-mock) implementa.
// Quando a API real chegar, ajuste só este arquivo e o HttpPrimeClient.
import { z } from 'zod';

export const abastecimentoSchema = z.object({
  id: z.string().min(1),
  placa: z.string().min(1),
  dataHora: z.coerce.date(),
  litros: z.number().positive(),
  valorTotal: z.number().nonnegative(),
  hodometroKm: z.number().int().nonnegative(),
  posto: z.string(),
  combustivel: z.enum(['diesel', 'diesel_s10', 'gasolina', 'etanol']),
});

export const listaAbastecimentosSchema = z.object({ dados: z.array(abastecimentoSchema) });

export const statusBloqueioSchema = z.object({
  placa: z.string().min(1),
  bloqueado: z.boolean(),
  motivo: z.string().nullable(),
  atualizadoEm: z.coerce.date(),
});

export type Abastecimento = z.infer<typeof abastecimentoSchema>;
export type StatusBloqueio = z.infer<typeof statusBloqueioSchema>;

export interface FiltroAbastecimentos {
  desde: Date;
  ate: Date;
  placa?: string;
}

/** Porta para o Prime. Implementações: HttpPrimeClient (real/mock HTTP) e InMemoryPrimeClient. */
export interface PrimeClient {
  listarAbastecimentos(filtro: FiltroAbastecimentos): Promise<Abastecimento[]>;
  consultarBloqueio(placa: string): Promise<StatusBloqueio>;
  bloquearAbastecimento(placa: string, motivo: string): Promise<StatusBloqueio>;
  liberarAbastecimento(placa: string): Promise<StatusBloqueio>;
}
