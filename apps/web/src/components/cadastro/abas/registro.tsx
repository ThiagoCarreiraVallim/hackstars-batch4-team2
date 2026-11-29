// Componente de cada aba do /cadastro, pelo id de ABAS_CADASTRO (lib/cadastro/abas.ts).
// Aba nova: um arquivo nesta pasta e uma linha aqui.
import type { ReactNode } from 'react';
import type { CadastroApi } from '@/lib/cadastro/api';
import { obterFiliaisPostosApi } from '@/lib/cadastro/filiais-postos-cliente';
import type { Sessao } from '@/lib/sessao';
import { AbaFiliaisPostosCarregada } from './filiais-postos';
import { AbaNovo } from './novo';
import { AbaPessoas } from './pessoas';
import { AbaVeiculos } from './veiculos';

export interface PropsAba {
  sessao: Sessao;
  api: CadastroApi;
  busca: Record<string, string | undefined>;
}

export const COMPONENTES_ABA: Record<string, (props: PropsAba) => Promise<ReactNode>> = {
  novo: ({ sessao, api }) => AbaNovo({ sessao, api }),
  pessoas: ({ api, busca }) => AbaPessoas({ api, busca }),
  veiculos: ({ api, busca }) => AbaVeiculos({ api, busca }),
  filiais: () =>
    AbaFiliaisPostosCarregada({ aba: 'filiais', api: obterFiliaisPostosApi('pagina') }),
  postos: () => AbaFiliaisPostosCarregada({ aba: 'postos', api: obterFiliaisPostosApi('pagina') }),
};
