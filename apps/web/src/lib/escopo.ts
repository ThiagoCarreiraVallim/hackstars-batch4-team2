// C4 no web: a área de dados da sessão (GET /me/escopo) e o filtro das telas de gestão que
// ainda leem mock de lib/dados, para não mostrar nada fora da área do gestor. A API aplica
// o mesmo escopo nas rotas dela; aqui é só a camada da tela.
import { dentroDoEscopo } from '@frota/auth';
import { obterDepartamentosApi } from './departamentos/cliente';
import { sessaoSimuladaAtiva } from './sessao';

/** `undefined` = sem restrição; `[]` = não vê nada. */
export interface Escopo {
  empresaIds?: string[];
  filialIds?: string[];
  departamentoIds?: string[];
}

/** Converte a resposta de /me/escopo (`null` = sem restrição). */
export function escopoDaResposta(r: {
  empresaIds: string[] | null;
  filialIds: string[] | null;
  departamentoIds: string[] | null;
}): Escopo {
  const escopo: Escopo = {};
  if (r.empresaIds) escopo.empresaIds = r.empresaIds;
  if (r.filialIds) escopo.filialIds = r.filialIds;
  if (r.departamentoIds) escopo.departamentoIds = r.departamentoIds;
  return escopo;
}

/** Área da sessão atual. Na sessão simulada (dev), sem restrição. */
export async function obterEscopo(): Promise<Escopo> {
  if (sessaoSimuladaAtiva()) return {};
  return escopoDaResposta(await obterDepartamentosApi('pagina').meuEscopo());
}

type Campo<T> = keyof T | ((item: T) => string | null | undefined);

const ler = <T>(item: T, campo: Campo<T> | undefined): string | null | undefined => {
  if (campo === undefined) return undefined;
  if (typeof campo === 'function') return campo(item);
  const valor = item[campo];
  return typeof valor === 'string' ? valor : null;
};

/**
 * Tira da lista o que está fora da área (filial e setor; sem departamento continua visível).
 * `campos` diz onde está a filial e o departamento de cada item (nome da chave ou função).
 */
export function filtrarPorEscopo<T>(
  itens: readonly T[],
  escopo: Escopo,
  campos: { filialId?: Campo<T>; departamentoId?: Campo<T> },
): T[] {
  return itens.filter((item) =>
    dentroDoEscopo(
      {
        filialId: campos.filialId === undefined ? undefined : ler(item, campos.filialId),
        departamentoId: ler(item, campos.departamentoId),
      },
      // campo ausente no item = aquele nível não se aplica
      {
        filialIds: campos.filialId === undefined ? undefined : escopo.filialIds,
        departamentoIds: escopo.departamentoIds,
      },
    ),
  );
}
