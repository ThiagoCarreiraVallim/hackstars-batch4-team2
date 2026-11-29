// Abas Filiais e Postos e preços do Cadastro (#70): quem vê, leitura dos formulários e textos.
// Sem I/O. A API valida de novo com zod e confere escopo e papel.
import { can } from '@frota/auth';
import {
  PRODUTOS_POSTO,
  SELOS_POSTO,
  cidadeAConfirmar,
  lerPrecoLitro,
  mensagemPrecoInvalido,
  type ProdutoPosto,
  type SeloPosto,
} from '@frota/domain';
import type { Sessao } from '../sessao';
import type {
  CorrecaoFilial,
  CorrecaoPosto,
  FilialCadastro,
  PrecoCadastro,
} from './filiais-postos-api';

export { cidadeAConfirmar };

/** As abas Filiais e Postos e preços aparecem só para a gestão de frota. */
export function podeCorrigirFiliaisPostos(
  sessao: Pick<Sessao, 'papeis' | 'roles' | 'scopes'> | null,
): boolean {
  return !!sessao && sessao.papeis.includes('gestao_frota') && can(sessao, 'veiculos:editar');
}

export const ABAS_FILIAIS_POSTOS = [
  { id: 'filiais', rotulo: 'Filiais' },
  { id: 'postos', rotulo: 'Postos e preços' },
] as const;
export type AbaFiliaisPostos = (typeof ABAS_FILIAIS_POSTOS)[number]['id'];

export const NOTA_FILIAIS = 'Unidade = filial.';
export const NOTA_POSTOS =
  'O condutor vê o preço do litro do combustível do veículo dele, junto de cada posto.';

export const SELO_ROTULOS: Record<SeloPosto, string> = {
  melhor_escolha: 'Melhor escolha',
  boa: 'Boa',
};

/** Colunas de preço da aba, na ordem da tabela. */
export const PRODUTO_COLUNAS: Record<ProdutoPosto, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel S500',
  diesel_s10: 'Diesel S10',
};

const precoBr = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});

/** 6.399 → "R$ 6,399"; 6.4 → "R$ 6,40". */
export function formatarPrecoLitro(preco: number): string {
  return precoBr.format(preco).replace(/\u00a0/g, ' ');
}

/** Valor inicial do campo de preço: 6.39 → "6,39". */
export function precoParaCampo(preco: number | undefined): string {
  return preco === undefined ? '' : String(preco).replace('.', ',');
}

export function formatarDistancia(km: number | null): string {
  return km === null ? '—' : `${String(km).replace('.', ',')} km`;
}

/** Preço só do RPA ou do seed (ninguém confirmou no Cadastro). */
export function precoProvisorio(preco: Pick<PrecoCadastro, 'origem'>): boolean {
  return preco.origem !== 'manual';
}

type Campos = Record<string, string | undefined>;
export type Leitura<T> = { ok: true; corpo: T } | { ok: false; erros: Record<string, string> };

export const ROTULOS_FILIAL = { empresa_id: 'Empresa', nome: 'Nome da filial', cidade: 'Cidade' };

/** Empresa, nome e cidade obrigatórios; "Não informada" não vale como cidade. */
export function lerFormFilial(campos: Campos): Leitura<CorrecaoFilial> {
  const empresa = campos.empresa_id?.trim() ?? '';
  const nome = campos.nome?.trim() ?? '';
  const cidade = campos.cidade?.trim() ?? '';
  const erros: Record<string, string> = {};
  if (!empresa) erros.empresa_id = 'Escolha a empresa.';
  if (!nome) erros.nome = 'Informe o nome da filial.';
  else if (nome.length > 100) erros.nome = 'Use até 100 caracteres.';
  if (cidadeAConfirmar(cidade)) erros.cidade = 'Informe a cidade.';
  else if (cidade.length > 100) erros.cidade = 'Use até 100 caracteres.';
  if (Object.keys(erros).length) return { ok: false, erros };
  return { ok: true, corpo: { empresa_id: empresa, nome, cidade } };
}

export const ROTULOS_POSTO: Record<string, string> = {
  nome: 'Nome',
  endereco: 'Endereço',
  distancia_km: 'Distância da rota (km)',
  selo: 'Selo',
  ...Object.fromEntries(PRODUTOS_POSTO.map((p) => [`preco_${p}`, PRODUTO_COLUNAS[p]])),
};

/**
 * Lê o formulário do posto. Preço aceita vírgula; só vai para a API o preço que mudou em
 * relação ao vigente (`atuais`), para não marcar como manual o que ninguém corrigiu.
 */
export function lerFormPosto(
  campos: Campos,
  atuais: Partial<Record<ProdutoPosto, number>>,
): Leitura<CorrecaoPosto> {
  const erros: Record<string, string> = {};
  const nome = campos.nome?.trim() ?? '';
  if (!nome) erros.nome = 'Informe o nome do posto.';
  else if (nome.length > 120) erros.nome = 'Use até 120 caracteres.';
  const endereco = campos.endereco?.trim() || null;
  if (endereco && endereco.length > 200) erros.endereco = 'Use até 200 caracteres.';

  const distTexto = campos.distancia_km?.trim().replace(',', '.') ?? '';
  const distancia = distTexto ? Number(distTexto) : null;
  if (distancia !== null && (!Number.isFinite(distancia) || distancia < 0 || distancia > 5000))
    erros.distancia_km = 'Distância inválida.';

  const seloTexto = campos.selo ?? '';
  const selo = (SELOS_POSTO as readonly string[]).includes(seloTexto)
    ? (seloTexto as SeloPosto)
    : null;
  if (seloTexto && !selo) erros.selo = 'Selo inválido.';

  const precos: Partial<Record<ProdutoPosto, number>> = {};
  for (const produto of PRODUTOS_POSTO) {
    const lido = lerPrecoLitro(campos[`preco_${produto}`] ?? '');
    if (!lido.ok) erros[`preco_${produto}`] = mensagemPrecoInvalido(produto);
    else if (lido.valor !== null && lido.valor !== atuais[produto]) precos[produto] = lido.valor;
  }

  if (Object.keys(erros).length) return { ok: false, erros };
  return {
    ok: true,
    corpo: { nome, endereco, distancia_km: distancia, selo, precos },
  };
}

/** Preço vigente por produto, para comparar no formulário. */
export function precosAtuais(precos: PrecoCadastro[]): Partial<Record<ProdutoPosto, number>> {
  return Object.fromEntries(precos.map((p) => [p.produto, p.preco]));
}

/** Nome da empresa da filial ("—" sem empresa). */
export function nomeEmpresa(
  filial: Pick<FilialCadastro, 'empresaId'>,
  empresas: { id: string; nome: string }[],
): string {
  return empresas.find((e) => e.id === filial.empresaId)?.nome ?? '—';
}
