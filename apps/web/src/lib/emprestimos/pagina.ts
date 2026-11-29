// Carga da página /emprestimos (Server Component fino): lista, pedidos para autorizar, veículos
// disponíveis e as equipes que os selects precisam, conforme o papel.
import type { DepartamentosApi } from '../departamentos/api';
import { ApiError } from '../usuarios/api';
import type { Emprestimo, EmprestimosApi, PessoaEquipe, VeiculoDisponivel } from './api';
import { chaveEquipe, equipesNecessarias, tituloTabela, visaoDaSessao, type Visao } from './tela';

export interface DadosPagina {
  visao: Visao;
  titulo: string;
  emprestimos: Emprestimo[];
  /** Gestor de Frota: aguardando autorização. */
  pendentes: Emprestimo[];
  /** Gestor de filial: formulário do pedido. */
  pedido: {
    veiculos: VeiculoDisponivel[];
    setores: { id: string; nome: string }[];
    equipes: Record<string, PessoaEquipe[]>;
  } | null;
  /** Equipes por setor (chaveEquipe) para designar saída e devolução. */
  equipes: Record<string, PessoaEquipe[]>;
}

export type Carga = { ok: true; dados: DadosPagina } | { ok: false; erro: string };

export async function carregarPagina(
  papeis: readonly string[],
  api: Pick<EmprestimosApi, 'listar' | 'disponiveis' | 'equipe'>,
  departamentos: Pick<DepartamentosApi, 'meuEscopo'>,
): Promise<Carga> {
  const visao = visaoDaSessao(papeis);
  try {
    const [emprestimos, escopo] = await Promise.all([
      api.listar(),
      visao.pede ? departamentos.meuEscopo() : Promise.resolve(null),
    ]);
    const filialId = escopo?.filialIds?.[0] ?? null;
    const setores = escopo?.departamentos ?? [];
    const pares = equipesNecessarias(emprestimos);
    const [veiculos, equipesPedido, equipesTabela] = await Promise.all([
      visao.pede
        ? api.disponiveis(setores.length === 1 ? setores[0]!.id : undefined)
        : Promise.resolve([]),
      Promise.all(setores.map(async (s) => [s.id, await api.equipe(s.id, filialId)] as const)),
      Promise.all(
        pares.map(
          async (p) =>
            [
              chaveEquipe(p.filialId, p.departamentoId),
              await api.equipe(p.departamentoId, p.filialId),
            ] as const,
        ),
      ),
    ]);
    return {
      ok: true,
      dados: {
        visao,
        titulo: tituloTabela(visao, setores),
        emprestimos,
        pendentes: visao.autoriza ? emprestimos.filter((e) => e.situacao === 'solicitado') : [],
        pedido: visao.pede
          ? { veiculos, setores, equipes: Object.fromEntries(equipesPedido) }
          : null,
        equipes: Object.fromEntries(equipesTabela),
      },
    };
  } catch (e) {
    return {
      ok: false,
      erro: e instanceof ApiError ? e.message : 'Não foi possível carregar os empréstimos.',
    };
  }
}
