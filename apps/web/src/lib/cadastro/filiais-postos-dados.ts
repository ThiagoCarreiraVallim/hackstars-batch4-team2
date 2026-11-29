// Carga das abas Filiais e Postos e preços no servidor (Server Component). Erro da API vira
// mensagem para a tela, sem derrubar a página.
import {
  ApiError,
  type EmpresaCadastro,
  type FilialCadastro,
  type FiliaisPostosApi,
  type PostoCadastro,
} from './filiais-postos-api';
import { ABAS_FILIAIS_POSTOS, type AbaFiliaisPostos } from './filiais-postos';

export type DadosAba =
  | { aba: 'filiais'; filiais: FilialCadastro[]; empresas: EmpresaCadastro[] }
  | { aba: 'postos'; postos: PostoCadastro[] }
  | { aba: AbaFiliaisPostos; erro: string };

/** `?aba=` da URL; desconhecida cai em Filiais. */
export function lerAba(valor: string | undefined): AbaFiliaisPostos {
  return ABAS_FILIAIS_POSTOS.some((a) => a.id === valor) ? (valor as AbaFiliaisPostos) : 'filiais';
}

export async function carregarAba(api: FiliaisPostosApi, aba: AbaFiliaisPostos): Promise<DadosAba> {
  try {
    if (aba === 'postos') return { aba, postos: await api.postos() };
    const [filiais, empresas] = await Promise.all([api.filiais(), api.empresas()]);
    return { aba, filiais, empresas };
  } catch (e) {
    return {
      aba,
      erro: e instanceof ApiError ? e.message : 'Não foi possível carregar os dados.',
    };
  }
}
