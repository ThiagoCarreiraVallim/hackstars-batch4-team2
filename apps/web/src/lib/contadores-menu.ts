// Contadores dos itens do menu da gestão (badge na sidebar). Só aparecem quando a API responde
// com dado: falha ou zero não mostra badge. A API aplica o escopo da sessão (C4).
import { can } from '@frota/auth';
import type { ChamadosApi } from './chamados-api/api';
import { obterChamadosApi } from './chamados-api/cliente';
import type { Sessao } from './sessao';

export interface ContadorMenu {
  total: number;
  /** Para leitor de tela, ex.: "chamados novos". */
  rotulo: string;
}

/** Até onde contamos; acima disso o badge mostra "99+". */
const LIMITE = 100;

export async function carregarContadoresMenu(
  sessao: Sessao | null,
  api: () => Pick<ChamadosApi, 'listar'> = () => obterChamadosApi('pagina'),
): Promise<Partial<Record<string, ContadorMenu>>> {
  const contadores: Partial<Record<string, ContadorMenu>> = {};
  if (can(sessao, 'chamados:gerir')) {
    try {
      const novos = (await api().listar({ etapa: 'novo', limite: LIMITE })).length;
      if (novos > 0) {
        contadores['/chamados'] = {
          total: novos,
          rotulo: novos === 1 ? 'chamado novo' : 'chamados novos',
        };
      }
    } catch {
      // sem dado da API, sem badge
    }
  }
  return contadores;
}
