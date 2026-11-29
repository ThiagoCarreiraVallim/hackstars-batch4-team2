// F04/C2: quem recebe cada aviso do checklist semanal (C1) e como o aviso é identificado.
// Telefone e nome são dados pessoais: só passam daqui para o agente, nunca para log.
import type { Notificacao, TipoNotificacao } from '../../lib/agente.client';

export interface PessoaAviso {
  pessoaId: string;
  nome: string;
}

/** Condutor fixo primeiro, depois quem tem posse aberta; sem repetição. */
export function usuariosDoVeiculo(
  condutorFixo: PessoaAviso | null,
  posses: PessoaAviso[],
): PessoaAviso[] {
  const vistos = new Set<string>();
  const lista: PessoaAviso[] = [];
  for (const p of condutorFixo ? [condutorFixo, ...posses] : posses) {
    if (vistos.has(p.pessoaId)) continue;
    vistos.add(p.pessoaId);
    lista.push(p);
  }
  return lista;
}

/**
 * Gestores da filial que cuidam do departamento do veículo. `departamentosDoGestor` devolve
 * `undefined` = sem restrição; com lista, o veículo precisa ter um departamento dela (o
 * protótipo avisava gestor de outro departamento).
 */
export async function gestoresDoVeiculo(
  gestores: PessoaAviso[],
  veiculo: { departamentoId: string | null },
  departamentosDoGestor: (pessoaId: string) => Promise<string[] | undefined>,
): Promise<PessoaAviso[]> {
  const escolhidos: PessoaAviso[] = [];
  for (const g of gestores) {
    const deps = await departamentosDoGestor(g.pessoaId);
    if (!deps || (veiculo.departamentoId !== null && deps.includes(veiculo.departamentoId))) {
      escolhidos.push(g);
    }
  }
  return escolhidos;
}

/** Junta listas sem repetir pessoa (a primeira ocorrência vale). */
export function semRepetir(...listas: PessoaAviso[][]): PessoaAviso[] {
  return usuariosDoVeiculo(null, listas.flat());
}

/**
 * `id_evento` determinístico (C1): o mesmo aviso para a mesma pessoa nunca sai duas vezes.
 * `chave` = `{veiculoId}:{prazoISO}` (lembrete, bloqueio) ou `{checklistId}` (em aprovação,
 * liberado).
 */
export function idEvento(tipo: TipoNotificacao, chave: string, pessoaId: string): string {
  return `${tipo}:${chave}:${pessoaId}`;
}

/** Um aviso por pessoa com telefone; quem não tem telefone fica de fora. */
export function montarNotificacoes(
  tipo: TipoNotificacao,
  chave: string,
  pessoas: PessoaAviso[],
  telefones: Map<string, string>,
  dados: Record<string, unknown>,
): Notificacao[] {
  return pessoas.flatMap((p) => {
    const telefone = telefones.get(p.pessoaId);
    return telefone
      ? [
          {
            idEvento: idEvento(tipo, chave, p.pessoaId),
            tipo,
            pessoaId: p.pessoaId,
            telefone,
            dados,
          },
        ]
      : [];
  });
}

/** Interseção de restrições (`undefined` = sem restrição; `[]` = nada passa). */
export function interseccao(a?: string[], b?: string[]): string[] | undefined {
  if (!a) return b;
  if (!b) return a;
  return a.filter((x) => b.includes(x));
}
